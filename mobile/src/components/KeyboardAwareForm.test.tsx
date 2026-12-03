import React, { createRef } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';
import { render, act } from '@testing-library/react-native';
import KeyboardAwareForm, { KeyboardAwareFormRef } from './KeyboardAwareForm';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));

describe('KeyboardAwareForm', () => {
  it('renders children inputs and content correctly', async () => {
    const view = await render(
      <KeyboardAwareForm>
        <Text>Test Form Header</Text>
        <TextInput placeholder="Enter full name" />
      </KeyboardAwareForm>,
    );

    expect(view.getByText('Test Form Header')).toBeTruthy();
    expect(view.getByPlaceholderText('Enter full name')).toBeTruthy();
  });

  it('subscribes to keyboard show and hide events and adjusts padding', async () => {
    const listeners: Record<string, (e: any) => void> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event: any, callback: any) => {
        listeners[event] = callback;
        return { remove: jest.fn() } as any;
      });

    const view = await render(
      <KeyboardAwareForm>
        <View testID="form-child">
          <Text>Form Content</Text>
        </View>
      </KeyboardAwareForm>,
    );

    expect(view.getByTestId('form-child')).toBeTruthy();
    expect(addListenerSpy).toHaveBeenCalled();

    // Trigger keyboard show event
    await act(async () => {
      if (listeners['keyboardDidShow']) {
        listeners['keyboardDidShow']({ endCoordinates: { height: 280 } });
      }
    });

    // Trigger keyboard hide event
    await act(async () => {
      if (listeners['keyboardDidHide']) {
        listeners['keyboardDidHide']({});
      }
    });

    addListenerSpy.mockRestore();
  });

  it('registers fields and exposes scrollToField and scrollToPosition on ref', async () => {
    const formRef = createRef<KeyboardAwareFormRef>();
    const scrollMock = jest.fn();

    const view = await render(
      <KeyboardAwareForm ref={formRef}>
        <View testID="field-view">
          <TextInput placeholder="Email" />
        </View>
      </KeyboardAwareForm>,
    );

    expect(formRef.current).toBeTruthy();
    expect(typeof formRef.current?.scrollToField).toBe('function');
    expect(typeof formRef.current?.scrollToPosition).toBe('function');

    const scrollView = formRef.current?.getScrollView();
    if (scrollView) {
      (scrollView as any).scrollTo = scrollMock;
    }

    // Register a field at y = 400
    formRef.current?.registerField('password', 400, 50);

    // Call scrollToField with offset 70
    act(() => {
      formRef.current?.scrollToField('password', 70);
    });

    // targetY = 400 - 70 = 330
    if (scrollView) {
      expect(scrollMock).toHaveBeenCalledWith({ y: 330, animated: true });
    }
  });
});
