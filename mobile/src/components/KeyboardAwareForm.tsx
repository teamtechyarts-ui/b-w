import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  EmitterSubscription,
  Keyboard,
  KeyboardAvoidingView,
  KeyboardEvent,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextInput,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface KeyboardAwareFormContextType {
  registerField: (fieldKey: string, y: number, height?: number) => void;
  unregisterField: (fieldKey: string) => void;
  scrollToField: (fieldKey: string, extraOffset?: number) => void;
  onFieldFocus: (fieldKey: string, extraOffset?: number) => void;
  isKeyboardVisible: boolean;
  keyboardHeight: number;
}

export const KeyboardAwareFormContext = createContext<KeyboardAwareFormContextType>({
  registerField: () => {},
  unregisterField: () => {},
  scrollToField: () => {},
  onFieldFocus: () => {},
  isKeyboardVisible: false,
  keyboardHeight: 0,
});

export function useKeyboardAwareForm() {
  return useContext(KeyboardAwareFormContext);
}

export interface KeyboardAwareFormRef {
  scrollToField: (fieldKey: string, extraOffset?: number) => void;
  scrollToPosition: (y: number, animated?: boolean) => void;
  scrollToEnd: (options?: { animated?: boolean }) => void;
  registerField: (fieldKey: string, y: number, height?: number) => void;
  unregisterField: (fieldKey: string) => void;
  onFieldFocus: (fieldKey: string, extraOffset?: number) => void;
  getScrollView: () => ScrollView | null;
}

export interface KeyboardAwareFormProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollRef?: any;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  bounces?: boolean;
  extraScrollHeight?: number;
  showsVerticalScrollIndicator?: boolean;
}

export const KeyboardAwareForm = React.forwardRef<
  KeyboardAwareFormRef,
  KeyboardAwareFormProps
>(function KeyboardAwareForm(
  {
    children,
    style,
    contentContainerStyle,
    scrollRef,
    keyboardShouldPersistTaps = 'handled',
    bounces = false,
    extraScrollHeight = 40,
    showsVerticalScrollIndicator = false,
  },
  ref
) {
  const insets = useSafeAreaInsets();
  const internalScrollRef = useRef<ScrollView | null>(null);
  const activeScrollRef = scrollRef || internalScrollRef;

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const fieldPositionsRef = useRef<Record<string, { y: number; height: number }>>({});
  const activeFieldKeyRef = useRef<string | null>(null);
  const scrollTimeoutRef = useRef<any>(null);

  const scrollToPosition = useCallback(
    (y: number, animated = true) => {
      if (activeScrollRef.current) {
        activeScrollRef.current.scrollTo({ y: Math.max(0, y), animated });
      }
    },
    [activeScrollRef]
  );

  const scrollToField = useCallback(
    (fieldKey: string, extraOffset = 70) => {
      const field = fieldPositionsRef.current[fieldKey];
      if (field && activeScrollRef.current) {
        const targetY = Math.max(0, field.y - extraOffset);
        activeScrollRef.current.scrollTo({ y: targetY, animated: true });
      }
    },
    [activeScrollRef]
  );

  const onFieldFocus = useCallback(
    (fieldKey: string, extraOffset = 70) => {
      activeFieldKeyRef.current = fieldKey;
      if (isKeyboardVisible) {
        scrollToField(fieldKey, extraOffset);
      }
    },
    [isKeyboardVisible, scrollToField]
  );

  const registerField = useCallback((fieldKey: string, y: number, height = 50) => {
    fieldPositionsRef.current[fieldKey] = { y, height };
  }, []);

  const unregisterField = useCallback((fieldKey: string) => {
    delete fieldPositionsRef.current[fieldKey];
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      scrollToField,
      scrollToPosition,
      scrollToEnd: (options) => activeScrollRef.current?.scrollToEnd(options),
      registerField,
      unregisterField,
      onFieldFocus,
      getScrollView: () => activeScrollRef.current,
    }),
    [scrollToField, scrollToPosition, registerField, unregisterField, onFieldFocus, activeScrollRef]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (event: KeyboardEvent) => {
      const height = event.endCoordinates ? event.endCoordinates.height : 0;
      setKeyboardHeight(height);
      setIsKeyboardVisible(true);

      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
      scrollTimeoutRef.current = setTimeout(() => {
        if (
          activeFieldKeyRef.current &&
          fieldPositionsRef.current[activeFieldKeyRef.current] !== undefined
        ) {
          scrollToField(activeFieldKeyRef.current);
        } else {
          // Generic fallback: measure currently focused TextInput if available
          try {
            const focused = TextInput.State?.currentlyFocusedInput?.();
            if (
              focused &&
              activeScrollRef.current &&
              typeof (focused as any).measureLayout === 'function'
            ) {
              (focused as any).measureLayout(
                activeScrollRef.current,
                (_left: number, top: number) => {
                  const targetY = Math.max(0, top - extraScrollHeight - 30);
                  activeScrollRef.current?.scrollTo({ y: targetY, animated: true });
                },
                () => {}
              );
            }
          } catch (_) {}
        }
      }, Platform.OS === 'android' ? 100 : 50);
    };

    const onHide = () => {
      setKeyboardHeight(0);
      setIsKeyboardVisible(false);
      activeFieldKeyRef.current = null;
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };

    const showSub: EmitterSubscription = Keyboard.addListener(showEvent, onShow);
    const hideSub: EmitterSubscription = Keyboard.addListener(hideEvent, onHide);

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [extraScrollHeight, scrollToField, activeScrollRef]);

  // Bottom inset calculation:
  // When keyboard is visible, provide full keyboard height + extra scroll height + safe insets
  // so all bottom elements and buttons have enough scroll travel to stay above the keyboard.
  const dynamicBottomInset =
    (isKeyboardVisible ? keyboardHeight + extraScrollHeight : 40) + insets.bottom;

  const contextValue: KeyboardAwareFormContextType = {
    registerField,
    unregisterField,
    scrollToField,
    onFieldFocus,
    isKeyboardVisible,
    keyboardHeight,
  };

  return (
    <KeyboardAwareFormContext.Provider value={contextValue}>
      <KeyboardAvoidingView
        style={[styles.avoidingView, style]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}>
        <ScrollView
          ref={activeScrollRef}
          style={styles.scrollView}
          contentContainerStyle={[
            styles.contentContainer,
            contentContainerStyle,
            { paddingBottom: dynamicBottomInset },
          ]}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
          bounces={bounces}
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          scrollEventThrottle={16}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </KeyboardAwareFormContext.Provider>
  );
});

const styles = StyleSheet.create({
  avoidingView: {
    flex: 1,
    width: '100%',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 30,
    paddingTop: 20,
  },
});

export default KeyboardAwareForm;
