import React from 'react';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import OrderReviewScreen from './OrderReviewScreen';
import {getActiveOffers, getLoyaltyInfo} from '../services/growthApi';
import {getMyPackages} from '../services/packagesApi';
import {checkOrderServiceability} from '../services/ordersApi';

jest.mock('../services/growthApi', () => ({getActiveOffers: jest.fn(), getLoyaltyInfo: jest.fn(), validateCoupon: jest.fn()}));
jest.mock('../services/packagesApi', () => ({getMyPackages: jest.fn()}));
jest.mock('../services/ordersApi', () => ({checkOrderServiceability: jest.fn()}));
const offers = getActiveOffers as jest.MockedFunction<typeof getActiveOffers>;
const loyalty = getLoyaltyInfo as jest.MockedFunction<typeof getLoyaltyInfo>;
const checkService = checkOrderServiceability as jest.MockedFunction<typeof checkOrderServiceability>;

describe('order review rewards summary', () => {
  beforeEach(() => {
    checkService.mockResolvedValue({
      serviceable: true,
      facilityId: 'fac-1',
      facilityName: 'Central Facility',
      pincode: '500068',
    });
  });

  it('shows coupon discount in the final estimate', async () => {
    offers.mockResolvedValue([]);
    loyalty.mockResolvedValue({balance: 0, transactions: []});
    (getMyPackages as jest.Mock).mockResolvedValue([]);
    const view = await render(<OrderReviewScreen
      selectedAddress={null} pickupDateLabel="Tomorrow" pickupSlotLabel="Morning"
      cartItems={[]} cartSubtotal={400} accessToken="token"
      coupon={{offerId: 'offer-1', code: 'SAVE10', discount: 10}}
      onCouponChange={jest.fn()} loyaltyPoints={0} onLoyaltyPointsChange={jest.fn()}
      selectedPackage={null} onPackageChange={jest.fn()}
      onBack={jest.fn()} onChangeAddress={jest.fn()} onChangePickupTime={jest.fn()}
      onContinueToPayment={jest.fn()}
    />);
    await waitFor(() => expect(view.getByText('Coupon discount')).toBeTruthy());
    expect(view.getByText('-₹10.00')).toBeTruthy();
    expect(view.getAllByText(/462.00/).length).toBeGreaterThan(0);
  });

  it('blocks continuing below the server minimum order amount', async () => {
    offers.mockResolvedValue([]); loyalty.mockResolvedValue({balance: 0, transactions: []});
    (getMyPackages as jest.Mock).mockResolvedValue([]);
    const onContinue = jest.fn();
    const view = await render(<OrderReviewScreen selectedAddress={null} pickupDateLabel="Tomorrow" pickupSlotLabel="Morning"
      cartItems={[]} cartSubtotal={400} pricingPolicy={{pickupDeliveryFee: 50, freeDeliveryThreshold: 500, gstRatePercent: 5, minimumOrderAmount: 450}}
      accessToken="token" coupon={null} onCouponChange={jest.fn()} loyaltyPoints={0} onLoyaltyPointsChange={jest.fn()}
      selectedPackage={null} onPackageChange={jest.fn()}
      onBack={jest.fn()} onChangeAddress={jest.fn()}
      onChangePickupTime={jest.fn()} onContinueToPayment={onContinue} />);
    await waitFor(() => expect(view.getByText('Minimum order ₹450.00.')).toBeTruthy());
    await fireEvent.press(view.getByText(/Continue to Payment/));
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('shows service available feedback for valid serviceable pincode', async () => {
    offers.mockResolvedValue([]); loyalty.mockResolvedValue({balance: 0, transactions: []});
    (getMyPackages as jest.Mock).mockResolvedValue([]);
    const validAddress: any = {
      id: 'addr-1',
      label: 'Home',
      address_line1: 'Road No 10',
      postal_code: '500068',
      city: 'Hyderabad',
      state: 'Telangana',
    };
    const view = await render(<OrderReviewScreen
      selectedAddress={validAddress} pickupDateLabel="Tomorrow" pickupSlotLabel="Morning"
      cartItems={[]} cartSubtotal={400} accessToken="token"
      coupon={null} onCouponChange={jest.fn()} loyaltyPoints={0} onLoyaltyPointsChange={jest.fn()}
      selectedPackage={null} onPackageChange={jest.fn()}
      onBack={jest.fn()} onChangeAddress={jest.fn()} onChangePickupTime={jest.fn()}
      onContinueToPayment={jest.fn()}
    />);
    await waitFor(() => expect(view.getByText('Service available in your area')).toBeTruthy());
    expect(view.getByText('Central Facility')).toBeTruthy();
  });

  it('prompts to update address when address has invalid/missing pincode', async () => {
    offers.mockResolvedValue([]); loyalty.mockResolvedValue({balance: 0, transactions: []});
    (getMyPackages as jest.Mock).mockResolvedValue([]);
    const addressWithoutPincode: any = {
      id: 'addr-2',
      label: 'Office',
      address_line1: 'Building B',
      postal_code: '',
    };
    const view = await render(<OrderReviewScreen
      selectedAddress={addressWithoutPincode} pickupDateLabel="Tomorrow" pickupSlotLabel="Morning"
      cartItems={[]} cartSubtotal={400} accessToken="token"
      coupon={null} onCouponChange={jest.fn()} loyaltyPoints={0} onLoyaltyPointsChange={jest.fn()}
      selectedPackage={null} onPackageChange={jest.fn()}
      onBack={jest.fn()} onChangeAddress={jest.fn()} onChangePickupTime={jest.fn()}
      onContinueToPayment={jest.fn()}
    />);
    await waitFor(() => expect(view.getByText('Pincode required')).toBeTruthy());
    expect(view.getByText('Please enter a valid 6-digit pincode for your pickup address.')).toBeTruthy();
    expect(view.getByText('Update Address')).toBeTruthy();
  });

  it('shows outside service area and disables continue when pincode is not serviceable', async () => {
    offers.mockResolvedValue([]); loyalty.mockResolvedValue({balance: 0, transactions: []});
    (getMyPackages as jest.Mock).mockResolvedValue([]);
    checkService.mockResolvedValueOnce({
      serviceable: false,
      reason: 'OUTSIDE_SERVICE_AREA',
      pincode: '500099',
      message: 'We currently do not provide pickup and delivery service in this pincode.',
    });
    const unserviceableAddress: any = {
      id: 'addr-3',
      label: 'Farmhouse',
      address_line1: 'Highway 44',
      postal_code: '500099',
    };
    const onContinue = jest.fn();
    const view = await render(<OrderReviewScreen
      selectedAddress={unserviceableAddress} pickupDateLabel="Tomorrow" pickupSlotLabel="Morning"
      cartItems={[]} cartSubtotal={400} accessToken="token"
      coupon={null} onCouponChange={jest.fn()} loyaltyPoints={0} onLoyaltyPointsChange={jest.fn()}
      selectedPackage={null} onPackageChange={jest.fn()}
      onBack={jest.fn()} onChangeAddress={jest.fn()} onChangePickupTime={jest.fn()}
      onContinueToPayment={onContinue}
    />);
    await waitFor(() => expect(view.getByText('Service not available')).toBeTruthy());
    expect(view.getByText('We currently do not provide pickup and delivery service in this pincode.')).toBeTruthy();

    await fireEvent.press(view.getByText('Service Unavailable'));
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('displays multi-photo progress, retry on failed upload, and allows >5 photos without cap', async () => {
    const addr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: 'Road 1',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
    };
    const view = await render(
      <OrderReviewScreen
        selectedAddress={addr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={jest.fn()}
        conditionPhotos={[
          {id: '1', uri: 'file://1.webp', name: '1.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded', storagePath: 'p/1.webp'},
          {id: '2', uri: 'file://2.webp', name: '2.webp', type: 'image/webp', size: 1000, uploadStatus: 'failed', uploadError: 'Upload failed'},
        ]}
        uploadingConditionPhotos={true}
        conditionPhotoProgress={{completed: 0, total: 2}}
        conditionPhotoNotice="Only the first 2 photos were added (maximum 5 photos per order)."
        onAddConditionPhoto={jest.fn()}
        onRemoveConditionPhoto={jest.fn()}
        onRetryConditionPhoto={jest.fn()}
        onUpdateConditionPhotoCaption={jest.fn()}
      />,
    );

    expect(view.getByText('Uploading 1 of 2 photos...')).toBeTruthy();
    expect(view.getByText('Only the first 2 photos were added (maximum 5 photos per order).')).toBeTruthy();
    expect(view.getByText('Retry')).toBeTruthy();

    await view.rerender(
      <OrderReviewScreen
        selectedAddress={addr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={jest.fn()}
        conditionPhotos={[
          {id: '1', uri: 'file://1.webp', name: '1.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
          {id: '2', uri: 'file://2.webp', name: '2.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
          {id: '3', uri: 'file://3.webp', name: '3.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
          {id: '4', uri: 'file://4.webp', name: '4.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
          {id: '5', uri: 'file://5.webp', name: '5.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
          {id: '6', uri: 'file://6.webp', name: '6.webp', type: 'image/webp', size: 1000, uploadStatus: 'uploaded'},
        ]}
        onAddConditionPhoto={jest.fn()}
      />,
    );

    expect(view.getByText('ADD GARMENT PHOTOS (OPTIONAL) · 6')).toBeTruthy();
    expect(view.getByLabelText('Choose garment photo from gallery')).toBeTruthy();
  });

  test('prompts OAuth users without a saved phone, validates 10-digit number, and saves before continuing', async () => {
    const profileApi = require('../services/profileApi');
    const updatePhoneSpy = jest
      .spyOn(profileApi, 'updateCustomerPhone')
      .mockResolvedValue({id: 'profile-1', full_name: 'Asha', phone: '+919876543210'});
    const onPhoneSaved = jest.fn();
    const onContinue = jest.fn();
    const sampleAddr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: '123 Main St',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
    };

    const view = await render(
      <OrderReviewScreen
        selectedAddress={sampleAddr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={onContinue}
        customerPhone={null}
        onPhoneSaved={onPhoneSaved}
      />,
    );

    await waitFor(() => expect(view.getByText('CONTACT MOBILE NUMBER (REQUIRED FOR PICKUP & DELIVERY)')).toBeTruthy());
    await fireEvent.press(view.getByLabelText(/Continue to Payment/i));
    expect(view.getByText('Please enter a valid 10-digit Indian mobile number starting with 6-9.')).toBeTruthy();
    expect(onContinue).not.toHaveBeenCalled();

    await fireEvent.changeText(view.getByLabelText('Contact mobile number'), '9876543210');
    await fireEvent.press(view.getByLabelText(/Continue to Payment/i));
    await waitFor(() => expect(updatePhoneSpy).toHaveBeenCalledWith('token', '+919876543210'));
    expect(onPhoneSaved).toHaveBeenCalledWith('+919876543210');
    expect(onContinue).toHaveBeenCalledTimes(1);
    updatePhoneSpy.mockRestore();
  });

  test('bypasses phone prompt when customerPhone is already saved', async () => {
    const onContinue = jest.fn();
    const sampleAddr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: '123 Main St',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
    };
    const view = await render(
      <OrderReviewScreen
        selectedAddress={sampleAddr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={onContinue}
        customerPhone="+919876543210"
      />,
    );

    await waitFor(() => expect(view.queryByText('CONTACT MOBILE NUMBER (REQUIRED FOR PICKUP & DELIVERY)')).toBeNull());
    await fireEvent.press(view.getByLabelText(/Continue to Payment/i));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  test('surfaces duplicate phone conflict error inline without navigating', async () => {
    const profileApi = require('../services/profileApi');
    const updatePhoneSpy = jest
      .spyOn(profileApi, 'updateCustomerPhone')
      .mockRejectedValue(new Error('This mobile number is already linked to another Bright & White account.'));
    const onContinue = jest.fn();
    const sampleAddr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: '123 Main St',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
    };

    const view = await render(
      <OrderReviewScreen
        selectedAddress={sampleAddr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={onContinue}
        customerPhone={null}
      />,
    );

    await fireEvent.changeText(view.getByLabelText('Contact mobile number'), '9876543210');
    await fireEvent.press(view.getByLabelText(/Continue to Payment/i));
    await waitFor(() =>
      expect(view.getByText('This mobile number is already linked to another Bright & White account.')).toBeTruthy(),
    );
    expect(onContinue).not.toHaveBeenCalled();
    updatePhoneSpy.mockRestore();
  });

  test('auto-fills 10-digit phone from selectedAddress when customerPhone is null and allows Continue without re-typing', async () => {
    const profileApi = require('../services/profileApi');
    const updatePhoneSpy = jest.spyOn(profileApi, 'updateCustomerPhone').mockResolvedValue({phone: '+919876543210'});
    const onContinue = jest.fn();
    const onPhoneSaved = jest.fn();
    const sampleAddr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: '123 Main St',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
      phone: '+91 98765 43210',
    } as any;

    const view = await render(
      <OrderReviewScreen
        selectedAddress={sampleAddr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={onContinue}
        customerPhone={null}
        onPhoneSaved={onPhoneSaved}
      />,
    );

    const input = view.getByLabelText('Contact mobile number');
    expect(input.props.value).toBe('9876543210');
    expect(view.getByText('Auto-filled from your profile · Edit if someone else is handing over')).toBeTruthy();

    await fireEvent.press(view.getByLabelText(/Continue to Payment/i));
    await waitFor(() => expect(updatePhoneSpy).toHaveBeenCalledWith('token', '+919876543210'));
    expect(onPhoneSaved).toHaveBeenCalledWith('+919876543210');
    expect(onContinue).toHaveBeenCalledTimes(1);
    updatePhoneSpy.mockRestore();
  });

  test('hydrates +919686388363 from getCustomerProfile when customerPhone prop is stale null and hides phone prompt', async () => {
    const profileApi = require('../services/profileApi');
    const getProfileSpy = jest.spyOn(profileApi, 'getCustomerProfile').mockResolvedValue({
      id: 'cust-1',
      profiles: {id: 'user-1', full_name: 'Customer', phone: '+919686388363'},
    });
    const onPhoneSaved = jest.fn();
    const sampleAddr = {
      id: 'addr-1',
      label: 'Home',
      address_line1: '123 Main St',
      address_line2: null,
      city: 'Hyderabad',
      state: 'Telangana',
      postal_code: '500068',
      latitude: null,
      longitude: null,
      is_default: true,
    };

    const view = await render(
      <OrderReviewScreen
        selectedAddress={sampleAddr}
        pickupDateLabel="Tomorrow"
        pickupSlotLabel="Morning"
        cartItems={[]}
        cartSubtotal={400}
        accessToken="token"
        coupon={null}
        onCouponChange={jest.fn()}
        loyaltyPoints={0}
        onLoyaltyPointsChange={jest.fn()}
        selectedPackage={null}
        onPackageChange={jest.fn()}
        onBack={jest.fn()}
        onChangeAddress={jest.fn()}
        onChangePickupTime={jest.fn()}
        onContinueToPayment={jest.fn()}
        customerPhone={null}
        onPhoneSaved={onPhoneSaved}
      />,
    );

    await waitFor(() => expect(onPhoneSaved).toHaveBeenCalledWith('+919686388363'));
    await waitFor(() =>
      expect(view.queryByText('CONTACT MOBILE NUMBER (REQUIRED FOR PICKUP & DELIVERY)')).toBeNull(),
    );
    getProfileSpy.mockRestore();
  });
});
