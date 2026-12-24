import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { NotificationSubscription } from '../entities/notification-subscription.entity.js';
import { NotificationSubscriptionArea } from '../entities/notification-subscription-area.entity.js';
import { NotificationDelivery } from '../entities/notification-delivery.entity.js';
import type { SubscriptionAreaDto } from '../dto/create-notification-subscription.dto.js';
import {
  DeliveryState,
  DeliveryChannel,
  NotificationDeliveryFilterDto,
} from '../dto/notification-delivery.dto.js';

@Injectable()
export class NotificationsRepository {
  constructor(
    @InjectRepository(NotificationSubscription)
    private readonly subscriptionRepo: Repository<NotificationSubscription>,
    @InjectRepository(NotificationDelivery)
    private readonly deliveryRepo: Repository<NotificationDelivery>,
    @InjectRepository(NotificationSubscriptionArea)
    private readonly areaRepo: Repository<NotificationSubscriptionArea>,
  ) {}

  // Subscription methods
  async findSubscriptionsByUser(
    userId: string,
  ): Promise<NotificationSubscription[]> {
    return this.subscriptionRepo.find({ where: { userId } });
  }

  async findSubscription(
    userId: string,
    category: string,
  ): Promise<NotificationSubscription | null> {
    return this.subscriptionRepo.findOne({ where: { userId, category } });
  }

  async upsertSubscription(
    subscription: Partial<NotificationSubscription>,
  ): Promise<NotificationSubscription> {
    if (!subscription.userId || !subscription.category) {
      throw new Error('userId and category are required');
    }
    await this.subscriptionRepo.upsert(subscription, {
      conflictPaths: ['userId', 'category'],
      skipUpdateIfNoValuesChanged: true,
    });
    const saved = await this.findSubscription(
      subscription.userId,
      subscription.category,
    );
    if (!saved) throw new Error('Failed to load saved subscription');
    return saved;
  }

  async deleteSubscription(userId: string, category: string): Promise<void> {
    await this.subscriptionRepo.delete({ userId, category });
  }

  async findAreas(
    userId: string,
    category: string,
  ): Promise<NotificationSubscriptionArea[]> {
    return this.areaRepo.find({
      where: { userId, category },
      order: { isPrimary: 'DESC', createdAt: 'ASC' },
    });
  }

  async replaceAreas(
    userId: string,
    category: string,
    areas: SubscriptionAreaDto[],
  ): Promise<NotificationSubscriptionArea[]> {
    await this.areaRepo.delete({ userId, category });
    if (!areas.length) return [];
    const rows = this.areaRepo.create(
      areas.map((area, index) => ({
        userId,
        category,
        name: area.name ?? null,
        latitude: area.latitude,
        longitude: area.longitude,
        radiusKm: area.areaOrRadius,
        isPrimary: index === 0,
      })),
    );
    return this.areaRepo.save(rows);
  }

  async findMatchingSubscriptions(
    category: string,
    latitude: number,
    longitude: number,
    priority: string,
  ): Promise<NotificationSubscription[]> {
    // Find subscriptions for this category with radius covering the location
    // and priority threshold <= notification priority
    const priorityOrder = { low: 0, normal: 1, high: 2, critical: 3 };
    const notificationPriority =
      priorityOrder[priority as keyof typeof priorityOrder] ?? 1;

    const primarySubscriptions = await this.subscriptionRepo
      .createQueryBuilder('sub')
      .where('sub.category = :category', { category })
      .andWhere(
        `ST_DWithin(
        ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
        ST_SetSRID(ST_MakePoint(sub.longitude, sub.latitude), 4326)::geography,
        sub.area_or_radius * 1000
      )`,
        { latitude, longitude },
      )
      .andWhere(
        `CASE sub.priority_threshold
          WHEN 'low' THEN 0
          WHEN 'normal' THEN 1
          WHEN 'high' THEN 2
          WHEN 'critical' THEN 3
          ELSE 1
        END <= :priority`,
        { priority: notificationPriority },
      )
      .getMany();

    const areaMatches = await this.areaRepo
      .createQueryBuilder('area')
      .select('area.userId', 'userId')
      .addSelect('area.category', 'category')
      .where('area.category = :category', { category })
      .andWhere(
        `ST_DWithin(
        ST_SetSRID(ST_MakePoint(:longitude, :latitude), 4326)::geography,
        ST_SetSRID(ST_MakePoint(area.longitude, area.latitude), 4326)::geography,
        area.radius_km * 1000
      )`,
        { latitude, longitude },
      )
      .getRawMany<{ userId: string; category: string }>();

    const seen = new Set<string>();
    const pairs: Array<{ userId: string; category: string }> = [];
    for (const pair of [
      ...primarySubscriptions.map((sub) => ({
        userId: sub.userId,
        category: sub.category,
      })),
      ...areaMatches,
    ]) {
      const key = `${pair.userId}:${pair.category}`;
      if (!pair.userId || seen.has(key)) continue;
      seen.add(key);
      pairs.push({ userId: pair.userId, category: pair.category });
    }
    if (!pairs.length) return [];

    const subscriptions = await this.subscriptionRepo.find({ where: pairs });
    return subscriptions.filter(
      (sub) =>
        this.priorityRank(sub.priorityThreshold) <= notificationPriority &&
        !this.isInQuietHours(sub.quietHours),
    );
  }

  private priorityRank(value: string): number {
    const order: Record<string, number> = {
      low: 0,
      normal: 1,
      high: 2,
      critical: 3,
    };
    return order[value] ?? 1;
  }

  private isInQuietHours(quietHours: any): boolean {
    if (!quietHours?.start || !quietHours?.end) return false;
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour * 60 + currentMinute;

    const [startHour, startMinute] = quietHours.start.split(':').map(Number);
    const [endHour, endMinute] = quietHours.end.split(':').map(Number);
    const startTime = startHour * 60 + startMinute;
    const endTime = endHour * 60 + endMinute;

    // Check days if specified
    if (quietHours.days?.length) {
      const dayNames = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
      ];
      const today = dayNames[now.getDay()];
      if (!quietHours.days.includes(today)) return false;
    }

    if (startTime <= endTime) {
      return currentTime >= startTime && currentTime <= endTime;
    } else {
      // Overnight quiet hours (e.g., 22:00 to 07:00)
      return currentTime >= startTime || currentTime <= endTime;
    }
  }

  // Delivery methods
  async createDelivery(
    delivery: Partial<NotificationDelivery>,
  ): Promise<NotificationDelivery> {
    const newDelivery = this.deliveryRepo.create(delivery);
    return this.deliveryRepo.save(newDelivery);
  }

  async findDelivery(id: string): Promise<NotificationDelivery | null> {
    return this.deliveryRepo.findOne({ where: { id } });
  }

  async updateDelivery(
    id: string,
    updates: Partial<NotificationDelivery>,
  ): Promise<NotificationDelivery | null> {
    await this.deliveryRepo.update(id, updates);
    return this.findDelivery(id);
  }

  async findDeliveriesByIncident(
    incidentId: string,
  ): Promise<NotificationDelivery[]> {
    return this.deliveryRepo.find({ where: { incidentIdOrSosId: incidentId } });
  }

  async findPendingDeliveries(limit = 100): Promise<NotificationDelivery[]> {
    return this.deliveryRepo.find({
      where: { deliveryState: DeliveryState.QUEUED },
      take: limit,
      order: { createdAt: 'ASC' },
    });
  }

  async findDeliveriesByRecipient(
    recipientId: string,
  ): Promise<NotificationDelivery[]> {
    return this.deliveryRepo.find({
      where: { recipientId },
      order: { createdAt: 'DESC' },
    });
  }

  async findDeliveriesPage(
    recipientId: string,
    cursor: { createdAt: string; id: string } | undefined,
    limit: number,
  ): Promise<NotificationDelivery[]> {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.recipientId = :recipientId', { recipientId })
      .orderBy('d.createdAt', 'DESC')
      .addOrderBy('d.id', 'DESC')
      .take(limit + 1);
    if (cursor) {
      qb.andWhere(
        '(d.createdAt < :cursorCreatedAt OR (d.createdAt = :cursorCreatedAt AND d.id < :cursorId))',
        { cursorCreatedAt: cursor.createdAt, cursorId: cursor.id },
      );
    }
    return qb.getMany();
  }

  async countRecentDeliveries(
    recipientId: string,
    incidentIdOrSosId: string,
    channel: DeliveryChannel,
    cooldownMinutes: number,
  ): Promise<number> {
    const since = new Date(Date.now() - cooldownMinutes * 60 * 1000);
    return this.deliveryRepo.count({
      where: {
        recipientId,
        incidentIdOrSosId,
        channel,
        createdAt: MoreThanOrEqual(since),
      },
    });
  }

  async getDeliveryStats(filters: {
    channel?: DeliveryChannel;
    deliveryState?: DeliveryState;
    since?: Date;
  }) {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .select('d.deliveryState', 'state')
      .addSelect('COUNT(*)', 'count');
    if (filters.channel)
      qb.andWhere('d.channel = :channel', { channel: filters.channel });
    if (filters.deliveryState)
      qb.andWhere('d.deliveryState = :state', { state: filters.deliveryState });
    if (filters.since)
      qb.andWhere('d.createdAt >= :since', { since: filters.since });
    qb.groupBy('d.deliveryState');
    const raw = await qb.getRawMany();
    return raw.reduce((acc, r) => ({ ...acc, [r.state]: Number(r.count) }), {});
  }

  async findFailedDeliveries(): Promise<NotificationDelivery[]> {
    return this.deliveryRepo.find({
      where: { deliveryState: DeliveryState.FAILED },
    });
  }

  async filterDeliveries(
    filters: NotificationDeliveryFilterDto,
  ): Promise<{ data: NotificationDelivery[]; total: number }> {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const [data, total] = await this.deliveryRepo.findAndCount({
      where: {
        ...(filters.incidentIdOrSosId && {
          incidentIdOrSosId: filters.incidentIdOrSosId,
        }),
        ...(filters.recipientId && { recipientId: filters.recipientId }),
        ...(filters.channel && { channel: filters.channel }),
        ...(filters.deliveryState && { deliveryState: filters.deliveryState }),
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }
}
