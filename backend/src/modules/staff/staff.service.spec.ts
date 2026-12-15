import { ForbiddenException } from '@nestjs/common';
import { StaffService } from './staff.service';

function fixture(admin = true) {
  const calls: Array<{table: string; method: string; value?: unknown}> = [];
  let roleLookups = 0;
  const from = jest.fn((table: string) => {
    const query: any = {};
    for (const method of ['select', 'eq', 'insert', 'upsert', 'update', 'delete', 'single', 'maybeSingle']) {
      query[method] = jest.fn((value?: unknown) => {
        calls.push({table, method, value});
        return query;
      });
    }
    query.then = (resolve: any) => {
      const data = table === 'profile_roles' ? [{roles: {code: admin && roleLookups++ === 0 ? 'admin' : 'driver'}}]
        : table === 'roles' ? {id: 'role-id'}
        : table === 'drivers' ? {id: 'driver-id', is_active: true, profiles: {id: 'profile-id'}}
        : table === 'profiles' ? {id: 'profile-id'}
        : {id: 'record-id', is_active: true};
      return Promise.resolve({data, error: null}).then(resolve);
    };
    return query;
  });
  const createUser = jest.fn().mockResolvedValue({data: {user: {id: 'new-profile-id'}}, error: null});
  const updateUserById = jest.fn().mockResolvedValue({data: {user: {id: 'profile-id'}}, error: null});
  const service = new StaffService({admin: {from, auth: {admin: {createUser, updateUserById}}}} as any);
  return {service, from, createUser, updateUserById, calls};
}

describe('Admin operational provisioning', () => {
  const driver = {phone: '+16505550102', fullName: 'Development Driver', role: 'driver' as const, pin: '123456'};

  it('rejects a Driver or Facility actor before creating a privileged account', async () => {
    const f = fixture(false);
    await expect(f.service.provision('driver-actor', driver)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(f.service.deactivate('driver-actor', 'other-id')).rejects.toBeInstanceOf(ForbiddenException);
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it('creates a Driver inactive first, assigns only the driver role, then activates', async () => {
    const f = fixture();
    await f.service.provision('admin-actor', driver);
    expect(f.createUser).toHaveBeenCalledWith(expect.objectContaining({
      phone: driver.phone, phone_confirm: true,
      user_metadata: expect.objectContaining({bw_staff_provisioning: true}),
    }));
    expect(f.calls.filter(call => call.table === 'customers')).toHaveLength(0);
    const profileUpserts = f.calls.filter(call => call.table === 'profiles' && call.method === 'upsert');
    const profileUpdates = f.calls.filter(call => call.table === 'profiles' && call.method === 'update');
    expect(profileUpserts[0].value).toEqual(expect.objectContaining({id: 'new-profile-id', is_active: false}));
    expect(profileUpdates[0].value).toEqual({is_active: true});
    const profileUpsertIndex = f.calls.findIndex(call => call.table === 'profiles' && call.method === 'upsert');
    const roleAssignIndex = f.calls.findIndex(call => call.table === 'profile_roles' && call.method === 'upsert');
    expect(profileUpsertIndex).toBeGreaterThanOrEqual(0);
    expect(roleAssignIndex).toBeGreaterThan(profileUpsertIndex);
    expect(f.calls.some(call => call.table === 'drivers' && call.method === 'insert')).toBe(true);
  });

  it('allows Admin to update driver PIN securely with hash and audit', async () => {
    const f = fixture();
    const result = await f.service.changeDriverPin('admin-actor', 'driver-profile-id', '654321');
    expect(result.success).toBe(true);
    expect(result.message).toBe('Driver PIN updated successfully');
    expect(f.updateUserById).toHaveBeenCalledWith('driver-profile-id', expect.objectContaining({
      password: '654321',
      app_metadata: expect.objectContaining({provider: 'phone'}),
    }));
    expect(f.calls.some(call => call.table === 'admin_staff_action_audit' && call.method === 'insert')).toBe(true);
  });

  it('requires an active facility for staff and never creates an Auth user otherwise', async () => {
    const f = fixture();
    await expect(f.service.provision('admin-actor', {phone: driver.phone, fullName: driver.fullName, role: 'facility_employee'})).rejects.toThrow('Active facility');
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it('provisions Facility Employee with active facility and 6-digit PIN', async () => {
    const f = fixture();
    const result = await f.service.provision('admin-actor', {
      phone: '+919876543210',
      fullName: 'Suresh Kumar',
      role: 'facility_employee',
      facilityId: 'facility-id',
      pin: '654321',
    });
    expect(result.success).toBe(true);
    expect(result.message).toBe('Facility Employee provisioned successfully');
    expect(f.createUser).toHaveBeenCalledWith(expect.objectContaining({
      phone: '+919876543210',
      email: 'facility.919876543210@brightwhite.internal',
      password: '654321',
      app_metadata: expect.objectContaining({
        employee_pin_hash: expect.stringMatching(/^pbkdf2:/),
        provider: 'phone',
      }),
    }));
    expect(f.calls.some(call => call.table === 'facility_employees' && call.method === 'insert')).toBe(true);
  });

  it('rejects Facility Employee provisioning when PIN is missing or invalid', async () => {
    const f = fixture();
    await expect(f.service.provision('admin-actor', {
      phone: '+919876543210',
      fullName: 'Suresh Kumar',
      role: 'facility_employee',
      facilityId: 'facility-id',
      pin: '123',
    })).rejects.toThrow('Facility Employee PIN is required and must be exactly 6 digits');
  });

  it('rejects Manager role from active provisioning', async () => {
    const f = fixture();
    await expect(f.service.provision('admin-actor', {
      phone: '+919876543210',
      fullName: 'Manager Name',
      role: 'manager' as any,
      facilityId: 'facility-id',
      pin: '123456',
    })).rejects.toThrow('Manager role is no longer available');
  });

  it('allows Admin to update facility employee PIN securely with hash and audit', async () => {
    const f = fixture();
    let lastEq: any = null;
    f.from.mockImplementation((table: string) => {
      const query: any = {};
      for (const method of ['select', 'eq', 'insert', 'upsert', 'update', 'delete', 'single', 'maybeSingle']) {
        query[method] = jest.fn((field?: unknown, value?: unknown) => {
          if (method === 'eq') lastEq = value !== undefined ? value : field;
          f.calls.push({table, method, value: value !== undefined ? value : field});
          return query;
        });
      }
      query.then = (resolve: any) => {
        const data = table === 'profile_roles'
          ? (lastEq === 'admin-actor' ? [{roles: {code: 'admin'}}] : [{roles: {code: 'facility_employee'}}])
          : table === 'facility_employees' ? {id: 'emp-id', is_active: true, facility_id: 'facility-1'}
          : table === 'profiles' ? {id: 'emp-profile-id', phone: '+919876543210', is_active: true}
          : {id: 'record-id', is_active: true};
        return Promise.resolve({data, error: null}).then(resolve);
      };
      return query;
    });

    const result = await f.service.changeStaffPin('admin-actor', 'emp-profile-id', '987654');
    expect(result.success).toBe(true);
    expect(result.message).toBe('Facility employee PIN updated successfully');
    expect(f.updateUserById).toHaveBeenCalledWith('emp-profile-id', expect.objectContaining({
      password: '987654',
      email: 'facility.919876543210@brightwhite.internal',
      app_metadata: expect.objectContaining({
        employee_pin_hash: expect.stringMatching(/^pbkdf2:/),
        provider: 'phone',
      }),
    }));
    expect(f.calls.some(call => call.table === 'admin_staff_action_audit' && call.method === 'insert')).toBe(true);
  });

  it('deactivates access and availability without deleting historical Driver rows', async () => {
    const f = fixture();
    await f.service.deactivate('admin-actor', 'driver-profile-id');
    expect(f.calls).toContainEqual({table: 'profiles', method: 'update', value: {is_active: false}});
    expect(f.calls).toContainEqual({table: 'drivers', method: 'update', value: {is_active: false, is_available: false}});
    expect(f.calls.some(call => call.method === 'delete')).toBe(false);
    expect(f.updateUserById).toHaveBeenCalledWith('driver-profile-id', {ban_duration: '876000h'});
    expect(f.calls.some(call => call.table === 'admin_staff_action_audit' && call.method === 'insert')).toBe(true);
  });

  it('re-enables staff using existing records and lifts the login ban', async () => {
    const f = fixture();
    await f.service.activate('admin-actor', 'driver-profile-id');
    expect(f.updateUserById).toHaveBeenCalledWith('driver-profile-id', {ban_duration: 'none'});
    expect(f.calls.some(call => call.method === 'delete')).toBe(false);
  });

  it('requires Admin for staff search, detail and facility reassignment', async () => {
    const f = fixture(false);
    await expect(f.service.list('driver-actor')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(f.service.detail('driver-actor', 'other-id')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(f.service.reassignFacility('driver-actor', 'other-id', 'facility-id')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rolls back newly created Auth user when role assignment fails', async () => {
    const deleteUser = jest.fn().mockResolvedValue({ data: null, error: null });
    const from = jest.fn((table: string) => {
      const query: any = {};
      for (const method of ['select', 'eq', 'insert', 'update', 'delete', 'single', 'maybeSingle']) {
        query[method] = jest.fn(() => query);
      }
      query.then = (resolve: any) => {
        if (table === 'profile_roles' && query.insert.mock.calls.length > 0) {
          return Promise.resolve({
            data: null,
            error: { code: '23503', message: 'violates foreign key constraint' },
          }).then(resolve);
        }
        const data =
          table === 'profile_roles'
            ? [{ roles: { code: 'admin' } }]
            : table === 'roles'
              ? { id: 'role-driver' }
              : { id: 'record-id', is_active: true };
        return Promise.resolve({ data, error: null }).then(resolve);
      };
      return query;
    });

    const createUser = jest.fn().mockResolvedValue({ data: { user: { id: 'orphan-user-1' } }, error: null });
    const service = new StaffService({
      admin: { from, auth: { admin: { createUser, deleteUser } } },
    } as any);

    await expect(service.provision('admin-actor', driver)).rejects.toThrow(
      'Staff role setup failed: violates foreign key constraint',
    );
    expect(deleteUser).toHaveBeenCalledWith('orphan-user-1');
  });

  it('recovers an existing inactive partial account instead of failing with duplicate phone', async () => {
    const from = jest.fn((table: string) => {
      const query: any = {};
      for (const method of ['select', 'eq', 'insert', 'upsert', 'update', 'single', 'maybeSingle']) {
        query[method] = jest.fn(() => query);
      }
      query.then = (resolve: any) => {
        const data =
          table === 'profile_roles'
            ? [{ roles: { code: 'admin' } }]
            : table === 'profiles'
              ? { id: 'inactive-user-1', is_active: false }
              : table === 'roles'
                ? { id: 'role-driver' }
                : { id: 'driver-1', is_active: true };
        return Promise.resolve({ data, error: null }).then(resolve);
      };
      return query;
    });

    const createUser = jest.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'User already registered' },
    });
    const updateUserById = jest.fn().mockResolvedValue({
      data: { user: { id: 'inactive-user-1' } },
      error: null,
    });

    const service = new StaffService({
      admin: { from, auth: { admin: { createUser, updateUserById } } },
    } as any);

    const result = await service.provision('admin-actor', driver);
    expect(result.success).toBe(true);
    expect(result.profileId).toBe('inactive-user-1');
    expect(result.active).toBe(true);
    expect(updateUserById).toHaveBeenCalledWith(
      'inactive-user-1',
      expect.objectContaining({ phone: driver.phone, password: driver.pin }),
    );
  });

  it('recovers an orphaned auth.users entry that has no public.profiles row yet', async () => {
    const upsertCalls: Array<{ table: string; value: any }> = [];
    const from = jest.fn((table: string) => {
      const query: any = {};
      for (const method of ['select', 'eq', 'insert', 'update', 'single', 'maybeSingle']) {
        query[method] = jest.fn(() => query);
      }
      query.upsert = jest.fn((value: any) => {
        upsertCalls.push({ table, value });
        return query;
      });
      query.then = (resolve: any) => {
        const data =
          table === 'profile_roles'
            ? [{ roles: { code: 'admin' } }]
            : table === 'profiles'
              ? (upsertCalls.some(c => c.table === 'profiles') ? { id: 'orphan-auth-1' } : null)
              : table === 'roles'
                ? { id: 'role-driver' }
                : { id: 'driver-1', is_active: true };
        return Promise.resolve({ data, error: null }).then(resolve);
      };
      return query;
    });

    const createUser = jest.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'User already registered' },
    });
    const listUsers = jest.fn().mockResolvedValue({
      data: { users: [{ id: 'orphan-auth-1', phone: driver.phone }] },
      error: null,
    });
    const updateUserById = jest.fn().mockResolvedValue({
      data: { user: { id: 'orphan-auth-1' } },
      error: null,
    });

    const service = new StaffService({
      admin: { from, auth: { admin: { createUser, listUsers, updateUserById } } },
    } as any);

    const result = await service.provision('admin-actor', driver);
    expect(result.success).toBe(true);
    expect(result.profileId).toBe('orphan-auth-1');
    expect(listUsers).toHaveBeenCalled();
    expect(upsertCalls.some(c => c.table === 'profiles' && c.value.id === 'orphan-auth-1')).toBe(true);
  });
});
