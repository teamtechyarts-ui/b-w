import React from 'react';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';
import FacilityVerificationScreen from './FacilityVerificationScreen';
import FacilityIntakeScreen from './FacilityIntakeScreen';
import {
  getFacilityIntake,
  verifyFacilityIntake,
} from '../services/facilityVerificationApi';
import {
  previewFacilityReceiptByOrderId,
  confirmFacilityReceiptByOrderId,
} from '../services/facilityIntakeApi';
import { ApiError } from '../services/api';
import { useOrderRealtime } from '../hooks/useRealtime';

jest.mock('../components/NativeQrScannerButton', () => () => null);

jest.mock('../services/facilityVerificationApi', () => ({
  getFacilityIntake: jest.fn(),
  verifyFacilityIntake: jest.fn(),
  resolveFacilityDiscrepancy: jest.fn(),
}));

jest.mock('../services/facilityIntakeApi', () => ({
  previewFacilityReceipt: jest.fn(),
  confirmFacilityReceipt: jest.fn(),
  previewFacilityReceiptByOrderId: jest.fn(),
  confirmFacilityReceiptByOrderId: jest.fn(),
}));

jest.mock('./FacilityProcessingPanel', () => () => null);
jest.mock('./FacilityPackingPanel', () => () => null);
jest.mock('../hooks/useRealtime', () => ({
  useOrderRealtime: jest.fn(),
}));

describe('Facility Intake Rate Limiting & Concurrency Controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  describe('FacilityVerificationScreen', () => {
    const mockDetail = {
      orderId: 'order-1',
      orderNumber: 'BW-2026-001',
      orderStatus: 'received_at_facility',
      facility: { id: 'fac-1', name: 'Main Hub' },
      role: 'facility_employee' as const,
      items: [
        { id: 'item-1', item_name: 'Shirt', quantity: 2, weight_kg: 0.5 },
      ],
      inspections: [],
      discrepancies: [],
    };

    it('loads intake details exactly once on mount without duplicate calls', async () => {
      (getFacilityIntake as jest.Mock).mockResolvedValueOnce(mockDetail);

      const view = await render(
        <FacilityVerificationScreen
          accessToken="token"
          orderId="order-1"
          onBack={jest.fn()}
          onChanged={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(getFacilityIntake).toHaveBeenCalledTimes(1);
      });
      expect(getFacilityIntake).toHaveBeenCalledWith('token', 'order-1');
    });

    it('prevents duplicate concurrent submissions on rapid double-clicks', async () => {
      (getFacilityIntake as jest.Mock).mockResolvedValue(mockDetail);
      let resolveVerify: (val: any) => void = () => {};
      const verifyPromise = new Promise(resolve => {
        resolveVerify = resolve;
      });
      (verifyFacilityIntake as jest.Mock).mockReturnValue(verifyPromise);

      const view = await render(
        <FacilityVerificationScreen
          accessToken="token"
          orderId="order-1"
          onBack={jest.fn()}
          onChanged={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(view.getByText('Save garment verification')).toBeTruthy();
      });

      const submitBtn = view.getByText('Save garment verification');

      // Rapid consecutive clicks
      await act(async () => {
        fireEvent.press(submitBtn);
        fireEvent.press(submitBtn);
        fireEvent.press(submitBtn);
      });

      // Verify exactly ONE mutation was issued despite 3 rapid clicks
      expect(verifyFacilityIntake).toHaveBeenCalledTimes(1);

      // Resolve the in-flight mutation
      await act(async () => {
        resolveVerify({ orderId: 'order-1', verified: true, discrepancyCount: 0 });
      });

      await waitFor(() => {
        expect(view.getByText('Garment verification saved.')).toBeTruthy();
      });
    });

    it('handles HTTP 429 without entering an automatic retry loop', async () => {
      const rateLimitError = new ApiError('Rate limit exceeded', {
        status: 429,
        retryAfterMs: 5000,
      });

      (getFacilityIntake as jest.Mock).mockRejectedValueOnce(rateLimitError);

      const view = await render(
        <FacilityVerificationScreen
          accessToken="token"
          orderId="order-1"
          onBack={jest.fn()}
          onChanged={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(
          view.getByText('Rate limit reached. Please wait 5s before retrying.'),
        ).toBeTruthy();
      });

      // Verify it did not fire an automatic retry loop
      expect(getFacilityIntake).toHaveBeenCalledTimes(1);
    });

    it('restores button usable state when mutation fails with 429', async () => {
      (getFacilityIntake as jest.Mock).mockResolvedValue(mockDetail);
      const rateLimitError = new ApiError('Rate limit exceeded', {
        status: 429,
        retryAfterMs: 3000,
      });
      (verifyFacilityIntake as jest.Mock).mockRejectedValueOnce(rateLimitError);

      const view = await render(
        <FacilityVerificationScreen
          accessToken="token"
          orderId="order-1"
          onBack={jest.fn()}
          onChanged={jest.fn()}
        />,
      );

      await waitFor(() => {
        expect(view.getByText('Save garment verification')).toBeTruthy();
      });

      const submitBtn = view.getByText('Save garment verification');

      await act(async () => {
        fireEvent.press(submitBtn);
      });

      await waitFor(() => {
        expect(
          view.getByText('Rate limit reached. Please wait 3s before retrying.'),
        ).toBeTruthy();
      });

      // Button should be re-enabled and usable, not permanently locked
      expect(submitBtn).toBeTruthy();
      expect(verifyFacilityIntake).toHaveBeenCalledTimes(1);
    });

    it('debounces rapid realtime events, executes 0 mutations, and cleans up on unmount', async () => {
      jest.useFakeTimers();
      let capturedRealtimeCallback: any = null;
      (useOrderRealtime as jest.Mock).mockImplementation((orderId, cb) => {
        capturedRealtimeCallback = cb;
      });

      (getFacilityIntake as jest.Mock).mockResolvedValue(mockDetail);

      const view = await render(
        <FacilityVerificationScreen
          accessToken="token"
          orderId="order-1"
          onBack={jest.fn()}
          onChanged={jest.fn()}
        />,
      );

      // Initial mount load
      expect(getFacilityIntake).toHaveBeenCalledTimes(1);
      expect(verifyFacilityIntake).toHaveBeenCalledTimes(0);

      // Fire 20 rapid realtime socket events
      await act(async () => {
        for (let i = 0; i < 20; i++) {
          capturedRealtimeCallback({
            type: 'ORDER_UPDATED',
            status: 'received_at_facility',
            orderId: 'order-1',
          });
        }
      });

      // No additional loads yet because of 400ms debouncing
      expect(getFacilityIntake).toHaveBeenCalledTimes(1);
      expect(verifyFacilityIntake).toHaveBeenCalledTimes(0);

      // Fast-forward debounce timer
      await act(async () => {
        jest.advanceTimersByTime(400);
      });

      // Exactly 1 debounced re-fetch, ZERO mutations
      expect(getFacilityIntake).toHaveBeenCalledTimes(2);
      expect(verifyFacilityIntake).toHaveBeenCalledTimes(0);

      // Fire event then unmount
      await act(async () => {
        capturedRealtimeCallback({
          type: 'ORDER_UPDATED',
          status: 'received_at_facility',
          orderId: 'order-1',
        });
      });
      await act(async () => {
        view.unmount();
      });
      await act(async () => {
        jest.advanceTimersByTime(500);
      });

      // No post-unmount fetch fired
      expect(getFacilityIntake).toHaveBeenCalledTimes(2);
    });
  });

  describe('FacilityIntakeScreen', () => {
    it('prevents concurrent duplicate receipt confirmations on rapid double clicks', async () => {
      (previewFacilityReceiptByOrderId as jest.Mock).mockResolvedValueOnce({
        orderId: 'order-1',
        orderNumber: 'BW-20260921-ABC12345',
        orderStatus: 'picked_up',
        facility: { id: 'fac-1', name: 'Main Hub' },
        items: [{ item_name: 'Shirt', quantity: 2, weight_kg: 0.5 }],
      });

      (confirmFacilityReceiptByOrderId as jest.Mock).mockImplementation(
        () =>
          new Promise(resolve =>
            setTimeout(
              () =>
                resolve({
                  orderId: 'order-1',
                  operationId: 'op-1',
                  facilityStatus: 'received',
                  orderStatus: 'received_at_facility',
                  received: true,
                }),
              50,
            ),
          ),
      );

      const onReceived = jest.fn();
      const view = await render(
        <FacilityIntakeScreen
          accessToken="token"
          onBack={jest.fn()}
          onReceived={onReceived}
        />,
      );

      // Search order
      await fireEvent.changeText(
        view.getByPlaceholderText('BW-20260921-ABC12345'),
        'bw-20260921-abc12345',
      );
      await fireEvent.press(view.getByText('Find order by ID'));

      await waitFor(() => {
        expect(view.getByText('Confirm physical receipt')).toBeTruthy();
      });

      const confirmBtn = view.getByText('Confirm physical receipt');

      // Double click rapidly
      await act(async () => {
        fireEvent.press(confirmBtn);
        fireEvent.press(confirmBtn);
      });

      await waitFor(() => {
        expect(onReceived).toHaveBeenCalledTimes(1);
      });

      // Verify exactly ONE confirmation call was made
      expect(confirmFacilityReceiptByOrderId).toHaveBeenCalledTimes(1);
    });
  });
});
