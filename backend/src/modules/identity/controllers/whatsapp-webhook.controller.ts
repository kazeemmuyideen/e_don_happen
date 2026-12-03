import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { WhatsAppCommandService } from '../services/whatsapp-command.service.js';
import { WhatsAppService } from '../services/whatsapp.service.js';

@ApiExcludeController()
@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly whatsapp: WhatsAppService,
    private readonly commands: WhatsAppCommandService,
  ) {}

  @Get()
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ) {
    this.whatsapp.verifyChallenge(mode, token);
    return challenge || '';
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(@Req() req: any, @Body() body: any) {
    this.whatsapp.verifySignature(req.rawBody, req.headers['x-hub-signature-256']);
    const statuses =
      body?.entry?.flatMap((entry: any) =>
        entry?.changes?.flatMap((change: any) =>
          change?.value?.statuses ? change.value.statuses : [],
        ),
      ) || [];
    const messages =
      body?.entry?.flatMap((entry: any) =>
        entry?.changes?.flatMap((change: any) =>
          change?.value?.messages ? change.value.messages : [],
        ),
      ) || [];

    let commands = { handled: 0, replied: 0, ignored: 0, failed: 0 };
    try {
      commands = await this.commands.handleInboundMessages(messages);
    } catch {
      this.logger.warn({ event: 'whatsapp.command.failed' });
    }

    return {
      received: true,
      statuses: statuses.length,
      messages: messages.length,
      commands,
    };
  }
}
