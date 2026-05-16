import * as migration_20260314_041541_referral_and_dp_system from './20260314_041541_referral_and_dp_system';

export const migrations = [
  {
    up: migration_20260314_041541_referral_and_dp_system.up,
    down: migration_20260314_041541_referral_and_dp_system.down,
    name: '20260314_041541_referral_and_dp_system'
  },
];
