import React, {useEffect, useMemo, useState} from 'react';
import {
  FlatList,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import AppIcon, {IconName} from '../components/AppIcon';
import {FontAwesomeIcon} from '@fortawesome/react-native-fontawesome';
import {faCartShopping} from '@fortawesome/free-solid-svg-icons';
import StateView from '../components/StateView';
import {borderRadius, colors, shadows, spacing, typography} from '../theme/designSystem';
import {getCategoryIconName} from '../utils/categoryIconMapping';
import {isMalformedCategoryName} from '../utils/categoryQuality';

export const ALL_SERVICES_CATEGORY = 'All Services';

type ServiceItem = {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  description: string | null;
  pricingUnit: string;
  price: number | null;
  facilityId: string | null;
};

type CategoryScreenProps = {
  categoryName: string;
  services: ServiceItem[];
  categories?: string[];
  cartItemCount: number;
  cartSubtotal: number;
  servicesLoading?: boolean;
  servicesError?: string;
  onRetryServices?: () => void;
  getQuantity: (serviceId: string) => number;
  onBack: () => void;
  onOpenCart: () => void;
  onUpdateQuantity: (
    service: ServiceItem,
    change: number,
  ) => void;
};

function formatMoney(value: number) {
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2);
}

function categoryDescription(name: string) {
  switch (name) {
    case ALL_SERVICES_CATEGORY:
      return 'Browse and add garments across all active categories';
    case 'Wash & Fold':
      return 'Everyday laundry washed, dried, and neatly folded';
    case 'Wash & Steam Iron':
      return 'Deep cleaned, sanitised, and steam ironed';
    case 'Premium Laundry':
      return 'Specialised care for delicate and luxury garments';
    case 'Wash & Iron':
      return 'Washed and crisply ironed for daily wear';
    case 'Steam Ironing':
      return 'Wrinkle-free steam pressing on hangers';
    case 'Dry Cleaning':
      return 'Chemical-free gentle dry cleaning for suits & silks';
    case 'Household & Linen Care':
      return 'Curtains, bedsheets, blankets, and towels';
    case 'Shoe Cleaning':
      return 'Deep cleaning, sanitisation, and buffing';
    case 'Add-On Services':
      return 'Antimicrobial rinse, stain removal & custom care';
    default:
      return 'Professional laundry care';
  }
}

export default function CategoryScreen({
  categoryName,
  services,
  categories,
  cartItemCount,
  cartSubtotal,
  servicesLoading = false,
  servicesError = '',
  onRetryServices,
  getQuantity,
  onBack,
  onOpenCart,
  onUpdateQuantity,
}: CategoryScreenProps) {
  const [activeCategory, setActiveCategory] = useState(categoryName);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectionItem, setInspectionItem] = useState<ServiceItem | null>(null);

  useEffect(() => {
    setActiveCategory(categoryName);
  }, [categoryName]);

  const categoryTabs = useMemo(() => {
    const sourceNames =
      categories && categories.length > 0
        ? categories
        : services.map(s => s.categoryName || '').filter(Boolean);
    const unique = Array.from(
      new Set(
        sourceNames.filter(
          name => name && name !== ALL_SERVICES_CATEGORY && !isMalformedCategoryName(name),
        ),
      ),
    );
    if (
      activeCategory &&
      activeCategory !== ALL_SERVICES_CATEGORY &&
      !unique.includes(activeCategory)
    ) {
      unique.unshift(activeCategory);
    }
    return [ALL_SERVICES_CATEGORY, ...unique];
  }, [categories, services, activeCategory]);

  const filteredServices = useMemo(() => {
    const byCategory =
      activeCategory === ALL_SERVICES_CATEGORY
        ? services
        : services.filter(s => s.categoryName === activeCategory);
    const query = searchQuery.trim().toLowerCase();
    if (!query) return byCategory;
    return byCategory.filter(
      s =>
        s.name.toLowerCase().includes(query) ||
        (s.description && s.description.toLowerCase().includes(query)) ||
        (activeCategory === ALL_SERVICES_CATEGORY &&
          s.categoryName &&
          s.categoryName.toLowerCase().includes(query)),
    );
  }, [services, activeCategory, searchQuery]);

  const renderServiceCard = ({item: service}: {item: ServiceItem}) => {
    const quantity = getQuantity(service.id);
    const unitPrice = service.price ?? 0;

    return (
      <View style={styles.serviceCard}>
        <View style={styles.cardInfoCol}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${service.name}, ₹${formatMoney(unitPrice)} per ${service.pricingUnit}. Tap for details.`}
            activeOpacity={0.7}
            onPress={() => setInspectionItem(service)}>
            {activeCategory === ALL_SERVICES_CATEGORY && service.categoryName ? (
              <Text style={styles.serviceCategoryTag}>{service.categoryName}</Text>
            ) : null}
            <Text style={styles.serviceName}>{service.name}</Text>
            {service.description ? (
              <Text style={styles.serviceDesc} numberOfLines={2}>
                {service.description}
              </Text>
            ) : null}
            <Text style={styles.servicePrice}>
              ₹{formatMoney(unitPrice)}{' '}
              <Text style={styles.pricingUnit}>/ {service.pricingUnit}</Text>
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.cardActionCol}>
          {quantity > 0 ? (
            <View style={styles.quantityControl}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Decrease quantity for ${service.name}`}
                style={styles.qtyBtn}
                onPress={() => onUpdateQuantity(service, -1)}>
                <AppIcon name="minus" size={14} color={colors.textPrimary} strokeWidth={2.5} />
              </TouchableOpacity>
              <Text style={styles.qtyCount}>{quantity}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Increase quantity for ${service.name}`}
                style={styles.qtyBtn}
                onPress={() => onUpdateQuantity(service, 1)}>
                <AppIcon name="plus" size={14} color={colors.textPrimary} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Add ${service.name} to cart`}
              style={styles.addButton}
              onPress={() => onUpdateQuantity(service, 1)}>
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.screenContainer}>
        {/* Header */}
        <View style={styles.pageHeader}>
          <TouchableOpacity
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}>
            <View style={styles.backRow}>
              <AppIcon name="arrow-left" size={16} color={colors.textPrimary} />
              <Text style={styles.pageBack}>Back</Text>
            </View>
          </TouchableOpacity>

          <Text style={styles.pageHeaderTitle} numberOfLines={1}>
            {activeCategory}
          </Text>

          <TouchableOpacity
            style={styles.headerCartButton}
            accessibilityRole="button"
            accessibilityLabel={`Cart with ${cartItemCount} items, total ₹${formatMoney(cartSubtotal)}`}
            onPress={onOpenCart}>
            <FontAwesomeIcon icon={faCartShopping} size={19} color={colors.textPrimary} />
            {cartItemCount > 0 ? (
              <View style={styles.headerCartBadge}>
                <Text style={styles.headerCartBadgeText}>{cartItemCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBarContainer}>
          <AppIcon name="search" size={16} color={colors.textMuted} />
          <TextInput
            accessibilityLabel={
              activeCategory === ALL_SERVICES_CATEGORY
                ? 'Search all services'
                : `Search in ${activeCategory}`
            }
            placeholder={
              activeCategory === ALL_SERVICES_CATEGORY
                ? 'Search all services...'
                : `Search in ${activeCategory}...`
            }
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearchQuery('')}>
              <AppIcon name="close" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Horizontal Category Tabs */}
        {categoryTabs.length > 1 ? (
          <View style={styles.categoryTabsWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryTabsContent}>
              {categoryTabs.map(tab => {
                const isSelected = tab === activeCategory;
                return (
                  <TouchableOpacity
                    key={tab}
                    accessibilityRole="tab"
                    accessibilityState={{selected: isSelected}}
                    style={[
                      styles.categoryTab,
                      isSelected && styles.categoryTabActive,
                    ]}
                    onPress={() => setActiveCategory(tab)}>
                    <Text
                      style={[
                        styles.categoryTabText,
                        isSelected && styles.categoryTabTextActive,
                      ]}>
                      {tab}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Category Hero Banner */}
        <View style={styles.categoryHero}>
          <View style={styles.heroIconBox}>
            <AppIcon
              name={getCategoryIconName(activeCategory)}
              size={24}
              color={colors.primary}
              accessibilityLabel={getCategoryIconName(activeCategory)}
            />
          </View>
          <View style={styles.heroTextCol}>
            <Text style={styles.heroTitle}>{activeCategory}</Text>
            <Text style={styles.heroSubtitle}>{categoryDescription(activeCategory)}</Text>
          </View>
        </View>

        {/* Services List */}
        <FlatList
          data={filteredServices}
          keyExtractor={item => item.id}
          renderItem={renderServiceCard}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            servicesLoading ? (
              <StateView
                type="loading"
                message="Loading services..."
              />
            ) : servicesError ? (
              <StateView
                type="error"
                title="Unable to load services"
                message={servicesError}
                actionLabel="Try again"
                onAction={onRetryServices}
              />
            ) : searchQuery.trim() ? (
              <StateView
                type="empty"
                icon="search"
                title="No services found"
                message={`We couldn't find any services matching "${searchQuery}".`}
                actionLabel="Clear Search"
                onAction={() => setSearchQuery('')}
              />
            ) : (
              <StateView
                type="empty"
                icon="box"
                title="No services available"
                message={
                  activeCategory === ALL_SERVICES_CATEGORY
                    ? 'No services are currently available.'
                    : 'No services are currently available in this category.'
                }
              />
            )
          }
        />

        {/* Floating Cart Bottom Bar */}
        {cartItemCount > 0 ? (
          <View style={styles.bottomCartBar}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`View Cart: ${cartItemCount} items, ₹${formatMoney(cartSubtotal)}`}
              style={styles.cartBarButton}
              onPress={onOpenCart}>
              <View style={styles.cartBarLeft}>
                <View style={styles.cartBadgeSmall}>
                  <Text style={styles.cartBadgeSmallText}>{cartItemCount}</Text>
                </View>
                <Text style={styles.cartBarLabel}>
                  {cartItemCount === 1 ? '1 Item' : `${cartItemCount} Items`}
                </Text>
              </View>

              <View style={styles.cartBarRight}>
                <Text style={styles.cartBarTotal}>
                  ₹{formatMoney(cartSubtotal)}
                </Text>
                <Text style={styles.cartBarAction}>View Cart</Text>
                <AppIcon name="arrow-right" size={16} color={colors.textInverse} strokeWidth={2.5} />
              </View>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Service Inspection Modal */}
        <Modal
          visible={inspectionItem !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setInspectionItem(null)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleRow}>
                  <AppIcon name="info" size={18} color={colors.primary} />
                  <Text style={styles.modalTitle}>{inspectionItem?.name}</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close service details"
                  style={styles.modalCloseBtn}
                  onPress={() => setInspectionItem(null)}>
                  <AppIcon name="close" size={18} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              <Text style={styles.modalDesc}>
                {inspectionItem?.description || 'Standard professional laundry care for this garment.'}
              </Text>

              <View style={styles.modalPricingCard}>
                <Text style={styles.modalPricingLabel}>Unit Price</Text>
                <Text style={styles.modalPricingValue}>
                  ₹{formatMoney(inspectionItem?.price ?? 0)} / {inspectionItem?.pricingUnit}
                </Text>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.modalDismissBtn}
                onPress={() => setInspectionItem(null)}>
                <Text style={styles.modalDismissBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screenContainer: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  pageHeader: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: {
    minWidth: 54,
    minHeight: 44,
    justifyContent: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pageBack: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pageHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    marginHorizontal: spacing.sm,
  },
  headerCartButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCartBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.full,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  headerCartBadgeText: {
    color: colors.textInverse,
    fontSize: 10,
    fontWeight: '800',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 44,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  categoryTabsWrapper: {
    marginBottom: spacing.md,
  },
  categoryTabsContent: {
    gap: spacing.sm,
    paddingRight: spacing.xs,
  },
  categoryTab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  categoryTabTextActive: {
    color: colors.textInverse,
  },
  categoryHero: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    ...shadows.sm,
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  heroSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 15,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  serviceCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...shadows.sm,
  },
  cardInfoCol: {
    flex: 1,
    paddingRight: spacing.md,
  },
  serviceCategoryTag: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 2,
  },
  serviceName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  serviceDesc: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 3,
    lineHeight: 16,
  },
  servicePrice: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 6,
  },
  pricingUnit: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textMuted,
  },
  cardActionCol: {
    alignItems: 'flex-end',
  },
  addButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 38,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: colors.textInverse,
    fontSize: 13,
    fontWeight: '700',
  },
  quantityControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surface,
  },
  qtyCount: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  bottomCartBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
  },
  cartBarButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    ...shadows.lg,
  },
  cartBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cartBadgeSmall: {
    backgroundColor: '#374151',
    borderRadius: borderRadius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  cartBadgeSmallText: {
    color: colors.textInverse,
    fontSize: 12,
    fontWeight: '800',
  },
  cartBarLabel: {
    color: colors.textInverse,
    fontSize: 14,
    fontWeight: '700',
  },
  cartBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cartBarTotal: {
    color: colors.textInverse,
    fontSize: 15,
    fontWeight: '900',
  },
  cartBarAction: {
    color: '#D1D5DB',
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  modalCloseBtn: {
    padding: spacing.xs,
  },
  modalDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: spacing.lg,
  },
  modalPricingCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalPricingLabel: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  },
  modalPricingValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  modalDismissBtn: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  modalDismissBtnText: {
    color: colors.textInverse,
    fontSize: 14,
    fontWeight: '700',
  },
});