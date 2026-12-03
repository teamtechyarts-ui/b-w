// @ts-ignore
jest.setTimeout(25000);
import React from 'react';
import {Linking} from 'react-native';
import {fireEvent, render} from '@testing-library/react-native';
import WelcomeScreen from './WelcomeScreen';

describe('WelcomeScreen', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('renders Developed by TechyArts below Privacy Policy and opens techyarts.com on press', async () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const view = await render(<WelcomeScreen onGetStarted={jest.fn()} />);

    expect(view.getByText('Clean clothes. Simple life.')).toBeTruthy();
    expect(view.getByLabelText('Privacy Policy')).toBeTruthy();
    const developerLink = view.getByLabelText('Developed by TechyArts');
    expect(developerLink).toBeTruthy();

    await fireEvent.press(developerLink);
    expect(openUrlSpy).toHaveBeenCalledWith('https://techyarts.com/');
  });
});
