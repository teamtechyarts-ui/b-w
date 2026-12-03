import React from 'react';
import { Text } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import ErrorBoundary from './ErrorBoundary';

const ProblemChild = ({ shouldThrow }: { shouldThrow?: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test crashing error');
  }
  return <Text>Normal Child</Text>;
};

describe('ErrorBoundary', () => {
  const originalWarn = console.warn;
  const originalError = console.error;

  beforeEach(() => {
    console.warn = jest.fn();
    console.error = jest.fn();
  });

  afterEach(() => {
    console.warn = originalWarn;
    console.error = originalError;
  });

  it('renders children when no error occurs', async () => {
    const view = await render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>,
    );

    expect(view.getByText('Normal Child')).toBeTruthy();
  });

  it('catches render error and displays recovery UI without crashing', async () => {
    const view = await render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(view.queryByText('Normal Child')).toBeNull();
    expect(view.getByText('Something went wrong')).toBeTruthy();
    expect(view.getByText('Reload App')).toBeTruthy();
  });

  it('resets state when Reload App is tapped', async () => {
    const onReset = jest.fn();
    const view = await render(
      <ErrorBoundary onReset={onReset}>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>,
    );

    await act(async () => {
      fireEvent.press(view.getByText('Reload App'));
    });
    expect(onReset).toHaveBeenCalled();
  });
});
