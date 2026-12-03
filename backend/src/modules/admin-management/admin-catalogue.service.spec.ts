import {BadRequestException, ConflictException, ForbiddenException} from '@nestjs/common';
import {AdminCatalogueService} from './admin-catalogue.service';

const fixture = (result: any = {data: {id: 'record'}, error: null}, serviceCount = 0) => {
  const rpc = jest.fn().mockResolvedValue(result);
  const eqIsActive = jest.fn().mockResolvedValue({count: serviceCount, error: null});
  const eqCategory = jest.fn().mockReturnValue({eq: eqIsActive});
  const selectServices = jest.fn().mockReturnValue({eq: eqCategory});
  const from = jest.fn((table: string) => {
    if (table === 'services') {
      return {select: selectServices};
    }
    return {};
  });
  return {service: new AdminCatalogueService({admin: {rpc, from}} as any), rpc, from};
};
describe('9E Admin catalogue', () => {
  it('passes actor and scoped price into audited atomic procedure', async () => {
    const {service, rpc} = fixture();
    await service.setPrice('admin', 'service', {price: 75, facilityId: 'facility'});
    expect(rpc).toHaveBeenCalledWith('admin_catalogue_change_atomic', {p_actor_profile_id: 'admin', p_action: 'set_price', p_payload: {serviceId: 'service', price: 75, facilityId: 'facility'}});
  });
  it('rejects negative and invalid policy values before database access', async () => {
    const {service, rpc} = fixture();
    expect(() => service.setPrice('admin', 'service', {price: -1})).toThrow(BadRequestException);
    expect(() => service.setPolicy('admin', {pickupDeliveryFee: 50, freeDeliveryThreshold: 500, gstRatePercent: 101, minimumOrderAmount: 0})).toThrow(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('maps role denial from the database', async () => {
    await expect(fixture({data: null, error: {code: '42501'}}).service.createCategory('driver', {name: 'Test'})).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('allows category deactivation via updateCategory even when inactive', async () => {
    const {service, rpc} = fixture({data: {id: 'cat-1', is_active: false}, error: null}, 0);
    await service.updateCategory('admin', 'cat-1', {isActive: false});
    expect(rpc).toHaveBeenCalledWith('admin_catalogue_change_atomic', {
      p_actor_profile_id: 'admin',
      p_action: 'update_category',
      p_payload: {id: 'cat-1', isActive: false},
    });
  });
  it('excludes deleted_at IS NOT NULL records in overview()', async () => {
    const catIs = jest.fn().mockReturnValue({order: jest.fn().mockResolvedValue({data: [], error: null})});
    const svcIs = jest.fn().mockReturnValue({order: jest.fn().mockResolvedValue({data: [], error: null})});
    const makeTable = (data: any = []) => {
      const resolved = Promise.resolve({data, error: null}) as any;
      resolved.limit = jest.fn().mockResolvedValue({data, error: null});
      return {
        select: jest.fn().mockImplementation(() => {
          const res = Promise.resolve({data, error: null}) as any;
          res.order = jest.fn().mockReturnValue(resolved);
          res.lte = jest.fn().mockReturnValue({
            or: jest.fn().mockReturnValue({order: jest.fn().mockResolvedValue({data, error: null})}),
            order: jest.fn().mockReturnValue({limit: jest.fn().mockReturnValue({maybeSingle: jest.fn().mockResolvedValue({data: {pickup_delivery_fee: 0, free_delivery_threshold: 0, gst_rate_percent: 0, minimum_order_amount: 0, effective_from: '2026-01-01'}, error: null})})}),
          });
          return res;
        }),
      };
    };
    const db = {
      from: jest.fn((table: string) => {
        if (table === 'service_categories') {
          return {select: jest.fn().mockReturnValue({is: catIs})};
        }
        if (table === 'services') {
          return {select: jest.fn().mockReturnValue({is: svcIs})};
        }
        return makeTable();
      }),
    };
    const svc = new AdminCatalogueService({admin: db} as any);
    await svc.overview();
    expect(catIs).toHaveBeenCalledWith('deleted_at', null);
    expect(svcIs).toHaveBeenCalledWith('deleted_at', null);
  });
  it('physically deletes an unreferenced service and tombstones a historically referenced service', async () => {
    const deleteEq = jest.fn().mockResolvedValue({error: null});
    const tombstoneSingle = jest.fn().mockResolvedValue({data: {id: 'svc-2', is_active: false, deleted_at: '2026-11-25T00:00:00Z'}, error: null});
    const makeServiceDb = (orderItemCount: number) => {
      const auditChain = {insert: jest.fn().mockReturnValue({then: jest.fn()})};
      return {
        from: jest.fn((table: string) => {
          if (table === 'profile_roles') {
            return {select: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({data: [{roles: {code: 'admin'}}], error: null})})};
          }
          if (table === 'services') {
            return {
              select: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  maybeSingle: jest.fn().mockResolvedValue({data: {id: 'svc-1', name: 'Test', is_active: true, deleted_at: null}, error: null}),
                }),
              }),
              delete: jest.fn().mockReturnValue({eq: deleteEq}),
              update: jest.fn().mockReturnValue({
                eq: jest.fn().mockReturnValue({
                  is: jest.fn().mockReturnValue({
                    select: jest.fn().mockReturnValue({single: tombstoneSingle}),
                  }),
                }),
              }),
            };
          }
          if (table === 'order_items') {
            return {select: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({count: orderItemCount, error: null})})};
          }
          if (table === 'package_service_limits' || table === 'package_usage') {
            return {select: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({count: 0, error: null})})};
          }
          if (table === 'admin_catalogue_audit') return auditChain;
          return {};
        }),
      };
    };

    const physicalRes = await new AdminCatalogueService({admin: makeServiceDb(0)} as any).deleteService('admin', 'svc-1');
    expect(physicalRes.deletionMode).toBe('physical');
    expect(deleteEq).toHaveBeenCalledWith('id', 'svc-1');

    const tombstoneRes = await new AdminCatalogueService({admin: makeServiceDb(3)} as any).deleteService('admin', 'svc-1');
    expect(tombstoneRes.deletionMode).toBe('tombstone');
    expect(tombstoneSingle).toHaveBeenCalled();
  });
  it('blocks deleteCategory with 409 when active services exist, tombstones when inactive services reference it, and physically deletes when empty', async () => {
    const makeCatDb = (servicesRows: any[]) => ({
      from: jest.fn((table: string) => {
        if (table === 'profile_roles') {
          return {select: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({data: [{roles: {code: 'admin'}}], error: null})})};
        }
        if (table === 'service_categories') {
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                maybeSingle: jest.fn().mockResolvedValue({data: {id: 'cat-1', name: 'Cat', is_active: true, deleted_at: null}, error: null}),
              }),
            }),
            delete: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({error: null})}),
            update: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                is: jest.fn().mockReturnValue({
                  select: jest.fn().mockReturnValue({
                    single: jest.fn().mockResolvedValue({data: {id: 'cat-1', is_active: false, deleted_at: '2026-11-25T00:00:00Z'}, error: null}),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'services') {
          return {select: jest.fn().mockReturnValue({eq: jest.fn().mockResolvedValue({data: servicesRows, error: null})})};
        }
        if (table === 'admin_catalogue_audit') {
          return {insert: jest.fn().mockReturnValue({then: jest.fn()})};
        }
        return {};
      }),
    });

    await expect(
      new AdminCatalogueService({admin: makeCatDb([{id: 's1', is_active: true, deleted_at: null}])} as any).deleteCategory('admin', 'cat-1'),
    ).rejects.toBeInstanceOf(ConflictException);

    const tombstoneRes = await new AdminCatalogueService({
      admin: makeCatDb([{id: 's1', is_active: false, deleted_at: null}]),
    } as any).deleteCategory('admin', 'cat-1');
    expect(tombstoneRes.deletionMode).toBe('tombstone');

    const physicalRes = await new AdminCatalogueService({
      admin: makeCatDb([]),
    } as any).deleteCategory('admin', 'cat-1');
    expect(physicalRes.deletionMode).toBe('physical');
  });
});
