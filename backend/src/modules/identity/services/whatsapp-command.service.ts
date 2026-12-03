import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, In } from 'typeorm';
import { Report } from '../../reports/entities/report.entity.js';
import { PUBLIC_REPORT_STATES } from '../../reports/interfaces/report.interface.js';
import { UserRepository } from '../repositories/user.repository.js';
import { normalizePhone } from '../utils/phone.js';
import { WhatsAppService } from './whatsapp.service.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUPPORTED_LANGUAGES = ['en', 'ha', 'yo', 'ig', 'pcm'];
const HELP_TEXT = [
  'Available commands:',
  'STATUS <id> - check a report',
  'STOP - stop WhatsApp updates',
  'START - resume WhatsApp updates',
  'LANG en|ha|yo|ig|pcm - change language',
].join('\n');

export interface InboundCommandResult {
  handled: number;
  replied: number;
  ignored: number;
  failed: number;
}

@Injectable()
export class WhatsAppCommandService {
  private readonly logger = new Logger(WhatsAppCommandService.name);

  constructor(
    private readonly users: UserRepository,
    private readonly db: DataSource,
    private readonly whatsapp: WhatsAppService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  async handleInboundMessages(
    messages: any[],
  ): Promise<InboundCommandResult> {
    const result: InboundCommandResult = {
      handled: 0,
      replied: 0,
      ignored: 0,
      failed: 0,
    };
    const items = Array.isArray(messages) ? messages : [];
    for (const message of items) {
      await this.handleMessage(message, result);
    }
    return result;
  }

  private async handleMessage(
    message: any,
    result: InboundCommandResult,
  ): Promise<void> {
    if (
      message?.type !== 'text' ||
      !message?.from ||
      typeof message?.text?.body !== 'string'
    ) {
      result.ignored++;
      return;
    }

    const body = message.text.body.trim();
    if (!body) {
      result.ignored++;
      return;
    }

    let phone: string;
    try {
      phone = normalizePhone(String(message.from));
    } catch {
      result.ignored++;
      return;
    }

    let user: Awaited<ReturnType<UserRepository['findByPhone']>>;
    try {
      user = await this.users.findByPhone(phone);
    } catch {
      result.failed++;
      this.logCommandError('lookup_failed', message);
      return;
    }
    if (!user) {
      result.ignored++;
      return;
    }

    const [rawCommand, ...args] = body.split(/\s+/);
    const command = rawCommand.toUpperCase();
    const optedOut = user.metadata?.whatsappOptOut === true;
    if (optedOut && command !== 'START' && command !== 'HELP') {
      result.ignored++;
      return;
    }

    result.handled++;

    let reply: string;
    try {
      switch (command) {
        case 'HELP':
          reply = HELP_TEXT;
          break;
        case 'STATUS':
          reply = await this.statusReply(args[0]);
          break;
        case 'STOP':
          await this.users.update(user.id, {
            metadata: { ...(user.metadata || {}), whatsappOptOut: true },
          });
          reply =
            'You will no longer receive WhatsApp updates. Reply START to resume.';
          break;
        case 'START':
          await this.users.update(user.id, {
            metadata: { ...(user.metadata || {}), whatsappOptOut: false },
          });
          reply = 'WhatsApp updates resumed.';
          break;
        case 'LANG':
          reply = await this.languageReply(user.id, args[0]);
          break;
        default:
          reply = 'Unknown command. Reply HELP for available commands.';
      }
    } catch {
      result.failed++;
      this.logCommandError('processing_failed', message);
      return;
    }

    try {
      await this.whatsapp.sendText(phone, reply);
      result.replied++;
    } catch {
      result.failed++;
      this.logCommandError('reply_failed', message);
    }
  }

  private async statusReply(id: string | undefined): Promise<string> {
    if (!id || !UUID_PATTERN.test(id)) {
      return 'Report not found.';
    }

    const report = await this.db.getRepository(Report).findOne({
      where: { id, state: In(PUBLIC_REPORT_STATES) },
    });
    if (
      !report ||
      !PUBLIC_REPORT_STATES.some((state) => state === report.state)
    ) {
      return 'Report not found.';
    }

    const area =
      report.metadata?.areaName || report.metadata?.postcodeArea || 'Unknown';
    const submitted = this.formatDate(report.submittedAt);
    return [
      `Report ${report.id.slice(0, 8)}`,
      `Category: ${report.category}`,
      `State: ${report.state}`,
      `Area: ${area}`,
      `Submitted: ${submitted}`,
    ].join('\n');
  }

  private async languageReply(
    userId: string,
    value: string | undefined,
  ): Promise<string> {
    const code = (value || '').toLowerCase();
    if (!SUPPORTED_LANGUAGES.includes(code)) {
      return `Supported languages: ${SUPPORTED_LANGUAGES.join(', ')}.`;
    }
    await this.users.update(userId, { language: code });
    return `Language set to ${code}.`;
  }

  private formatDate(value: Date | string | undefined): string {
    if (!value) return 'Unknown';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return 'Unknown';
    return date.toISOString().slice(0, 10);
  }

  private logCommandError(event: string, message: any): void {
    this.logger.warn({
      event: `whatsapp.command.${event}`,
      messageId: message?.id,
      type: message?.type,
    });
  }
}
