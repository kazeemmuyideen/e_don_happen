import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { NotificationSubscription } from './notification-subscription.entity.js';

@Entity('notification_subscription_areas')
export class NotificationSubscriptionArea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'varchar', length: 50 })
  category: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name: string | null;

  @Column({ type: 'float' })
  latitude: number;

  @Column({ type: 'float' })
  longitude: number;

  @Column({ type: 'float', name: 'radius_km' })
  radiusKm: number;

  @Column({ type: 'boolean', name: 'is_primary', default: false })
  isPrimary: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @ManyToOne('NotificationSubscription', 'areas')
  @JoinColumn([
    { name: 'user_id', referencedColumnName: 'userId' },
    { name: 'category', referencedColumnName: 'category' },
  ])
  subscription: NotificationSubscription;
}
