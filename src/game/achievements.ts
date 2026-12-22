export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  badge: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_bell',
    title: 'First Bell',
    description: 'Reach Mission College and finish a journey.',
    badge: 'BELL'
  },
  {
    id: 'on_time_hero',
    title: 'Right On Time',
    description: 'Arrive at the right classroom with the On Time! ending.',
    badge: 'TIME'
  },
  {
    id: 'dry_shoes',
    title: 'Dry Shoes',
    description: 'Clear the Bus Stop without stepping in a puddle.',
    badge: 'DRY'
  },
  {
    id: 'steady_rider',
    title: 'Steady Rider',
    description: 'Complete the bus ride with zero falls.',
    badge: 'HOLD'
  },
  {
    id: 'quick_draw',
    title: 'Quick Draw',
    description: 'Show your ID card at the gate in under 2.0s.',
    badge: 'ID'
  },
  {
    id: 'peak_commuter',
    title: 'Peak Commuter',
    description: 'Finish a journey on Hard or Expert difficulty.',
    badge: 'PRO'
  }
];
