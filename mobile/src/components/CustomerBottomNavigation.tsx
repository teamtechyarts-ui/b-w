import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {FontAwesomeIcon} from '@fortawesome/react-native-fontawesome';
import {faHouse, faUser} from '@fortawesome/free-regular-svg-icons';
import {faBox} from '@fortawesome/free-solid-svg-icons';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import {colors} from '../theme/designSystem';

export type CustomerTab = 'home' | 'orders' | 'account';

type Props = {
  active: CustomerTab;
  onHome: () => void;
  onOrders: () => void;
  onAccount: () => void;
  onPackages?: () => void;
};

const tabs: {key: CustomerTab; label: string; icon: IconDefinition}[] = [
  {key: 'home', label: 'Home', icon: faHouse},
  {key: 'orders', label: 'Orders', icon: faBox},
  {key: 'account', label: 'Account', icon: faUser},
];

export default function CustomerBottomNavigation({
  active,
  onHome,
  onOrders,
  onAccount,
}: Props) {
  const insets = useSafeAreaInsets();
  const bottomInset = insets?.bottom ?? 0;

  const handlers = {
    home: onHome,
    orders: onOrders,
    account: onAccount,
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: bottomInset,
          height: 60 + bottomInset,
        },
      ]}>
      {tabs.map(tab => {
        const isSelected = tab.key === active;
        const activeColor = '#0F172A';
        const inactiveColor = '#94A3B8';
        return (
          <TouchableOpacity
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{selected: isSelected}}
            accessibilityLabel={tab.label}
            style={styles.tab}
            onPress={handlers[tab.key]}>
            <View style={styles.iconContainer}>
              <FontAwesomeIcon
                icon={tab.icon}
                size={20}
                color={isSelected ? activeColor : inactiveColor}
              />
            </View>
            <Text style={[styles.label, isSelected && styles.active]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 60,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 44,
  },
  iconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  active: {
    color: '#0F172A',
    fontWeight: '700',
  },
});
