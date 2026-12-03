// @ts-ignore
jest.setTimeout(25000);
import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
import CategoryScreen, {ALL_SERVICES_CATEGORY} from './CategoryScreen';
import type {ServiceItem} from '../types/service';

const services: ServiceItem[] = [
  {
    id: 'svc-1',
    categoryId: 'cat-1',
    categoryName: 'Wash & Fold',
    name: 'Regular Wash & Fold',
    description: 'Everyday wash and fold per kg',
    pricingUnit: 'kg',
    price: 89,
    facilityId: null,
  },
  {
    id: 'svc-2',
    categoryId: 'cat-2',
    categoryName: 'Dry Cleaning',
    name: 'Suit 2-Piece',
    description: 'Gentle dry cleaning for suits',
    pricingUnit: 'piece',
    price: 350,
    facilityId: null,
  },
  {
    id: 'svc-3',
    categoryId: 'cat-3',
    categoryName: 'Steam Ironing',
    name: 'Shirt Steam Press',
    description: 'Crisp steam pressing',
    pricingUnit: 'piece',
    price: 25,
    facilityId: null,
  },
];

const baseProps = {
  services,
  categories: ['Wash & Fold', 'Dry Cleaning', 'Steam Ironing'],
  cartItemCount: 0,
  cartSubtotal: 0,
  getQuantity: () => 0,
  onBack: jest.fn(),
  onOpenCart: jest.fn(),
  onUpdateQuantity: jest.fn(),
};

describe('CategoryScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows all active categories and services when opened with All Services', async () => {
    const view = await render(
      <CategoryScreen {...baseProps} categoryName={ALL_SERVICES_CATEGORY} />,
    );

    expect(view.getByText('Regular Wash & Fold')).toBeTruthy();
    expect(view.getByText('Suit 2-Piece')).toBeTruthy();
    expect(view.getByText('Shirt Steam Press')).toBeTruthy();

    await fireEvent.changeText(view.getByLabelText('Search all services'), 'Suit');
    expect(view.queryByText('Regular Wash & Fold')).toBeNull();
    expect(view.getByText('Suit 2-Piece')).toBeTruthy();
  });

  it('opens focused on a specific category and lets users switch to other categories or All Services', async () => {
    const view = await render(
      <CategoryScreen {...baseProps} categoryName="Wash & Fold" />,
    );

    expect(view.getByText('Regular Wash & Fold')).toBeTruthy();
    expect(view.queryByText('Suit 2-Piece')).toBeNull();

    await fireEvent.press(view.getByRole('tab', {name: 'Dry Cleaning'}));
    expect(view.queryByText('Regular Wash & Fold')).toBeNull();
    expect(view.getByText('Suit 2-Piece')).toBeTruthy();

    await fireEvent.press(view.getByRole('tab', {name: ALL_SERVICES_CATEGORY}));
    expect(view.getByText('Regular Wash & Fold')).toBeTruthy();
    expect(view.getByText('Suit 2-Piece')).toBeTruthy();
    expect(view.getByText('Shirt Steam Press')).toBeTruthy();
  });

  it('preserves cart bar actions and quantity updates across category switches', async () => {
    const onUpdateQuantity = jest.fn();
    const onOpenCart = jest.fn();
    const view = await render(
      <CategoryScreen
        {...baseProps}
        categoryName={ALL_SERVICES_CATEGORY}
        cartItemCount={1}
        cartSubtotal={89}
        getQuantity={id => (id === 'svc-1' ? 1 : 0)}
        onUpdateQuantity={onUpdateQuantity}
        onOpenCart={onOpenCart}
      />,
    );

    expect(view.getByText('1 Item')).toBeTruthy();
    expect(view.getByText('₹89')).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Add Suit 2-Piece to cart'));
    expect(onUpdateQuantity).toHaveBeenCalledWith(services[1], 1);

    await fireEvent.press(view.getByLabelText('View Cart: 1 items, ₹89'));
    expect(onOpenCart).toHaveBeenCalled();
  });
});
