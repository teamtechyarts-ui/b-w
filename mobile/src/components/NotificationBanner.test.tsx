import React from 'react';
import {render, fireEvent, act, waitFor} from '@testing-library/react-native';
import NotificationBanner from './NotificationBanner';
import {realtimeService} from '../services/realtimeService';
import {navigateSafely} from '../navigation/navigationRef';

jest.mock('../services/pushNotificationService', () => ({
  requestNotificationPermission: jest.fn().mockResolvedValue(true),
  showWebNotification: jest.fn(),
}));

jest.mock('../navigation/navigationRef', () => ({
  navigateSafely: jest.fn(),
}));

jest.mock('../services/soundService', () => ({
  soundService: {
    playNotificationSound: jest.fn(),
  },
}));

describe('NotificationBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing initially when there are no active notifications', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );
    expect(view.queryByText('Just now')).toBeNull();
  });

  it('visibly presents notification banner when NOTIFICATION_CREATED event arrives', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('NOTIFICATION_CREATED', {
        id: 'notif-100',
        title: 'Order Ready for Pickup',
        body: 'Your laundry has been washed and packed.',
        orderId: 'order-123',
        profileId: 'user-1',
      });
    });

    await waitFor(() => expect(view.getByText('Order Ready for Pickup')).toBeTruthy());
    expect(view.getByText('Your laundry has been washed and packed.')).toBeTruthy();
  });

  it('visibly presents DRIVER_ARRIVED_AT_FACILITY banner for facility staff', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="staff-1" role="facility_employee" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('DRIVER_ARRIVED_AT_FACILITY', {
        orderId: 'order-999',
        orderNumber: 'BW-999',
        facilityId: 'facility-1',
      });
    });

    await waitFor(() => expect(view.getByText('Driver Arrived at Facility')).toBeTruthy());
    expect(view.getByText('Driver arrived at facility for order #BW-999. Ready for intake.')).toBeTruthy();
  });

  it('navigates to relevant screen when banner is pressed', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('NOTIFICATION_CREATED', {
        id: 'notif-200',
        title: 'Driver on the way',
        body: 'Your driver is en route.',
        orderId: 'order-456',
        profileId: 'user-1',
      });
    });

    await waitFor(() => expect(view.getByText('Driver on the way')).toBeTruthy());
    fireEvent.press(view.getByText('Driver on the way'));
    expect(navigateSafely).toHaveBeenCalledWith('OrderDetails', {orderId: 'order-456'});
  });

  it('dismisses banner when close button is pressed', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('NOTIFICATION_CREATED', {
        id: 'notif-300',
        title: 'Payment Successful',
        body: 'Payment received.',
        orderId: 'order-789',
        profileId: 'user-1',
      });
    });

    await waitFor(() => expect(view.getByText('Payment Successful')).toBeTruthy());
    const closeBtn = view.getByText('✕');
    fireEvent.press(closeBtn);

    await waitFor(() => expect(view.queryByText('Payment Successful')).toBeNull());
  });

  it('isolates recipients: does NOT display notification intended for another user', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('NOTIFICATION_CREATED', {
        id: 'notif-400',
        title: 'Driver Confirmed',
        body: 'Your driver has accepted the order.',
        orderId: 'order-999',
        profileId: 'user-2', // Intended for user-2, NOT user-1!
      });
    });

    expect(view.queryByText('Driver Confirmed')).toBeNull();
  });

  it('isolates roles: does NOT display DRIVER_ARRIVED_AT_FACILITY to customers', async () => {
    const view = await render(
      <NotificationBanner accessToken="test-token" profileId="user-1" role="customer" />,
    );

    await act(async () => {
      await new Promise(r => setTimeout(r, 20));
      (realtimeService as any).dispatchIncomingEvent('DRIVER_ARRIVED_AT_FACILITY', {
        orderId: 'order-888',
        orderNumber: 'BW-888',
        facilityId: 'facility-1',
      });
    });

    expect(view.queryByText('Driver Arrived at Facility')).toBeNull();
  });
});
