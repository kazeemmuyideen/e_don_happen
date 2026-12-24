import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ReportsService } from '../services/reports.service.js';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function page(title: string, description: string, url: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:type" content="article" />
<meta property="og:url" content="${escapeHtml(url)}" />
<meta property="og:site_name" content="E don happen" />
<meta property="og:locale" content="en_NG" />
<meta name="twitter:card" content="summary" />
<meta name="theme-color" content="#19B84B" />
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #f7faf7; color: #303234; }
main { max-width: 36rem; margin: 0 auto; padding: 3rem 1.25rem; }
.card { background: #fff; border: 1px solid rgba(48,50,52,.1); border-radius: 1rem; padding: 1.5rem; }
h1 { font-size: 1.35rem; margin: .75rem 0 .5rem; }
p { line-height: 1.6; color: #4b4e51; }
.chip { display: inline-block; background: #e9f9ee; color: #076b2b; border-radius: 999px; padding: .2rem .7rem; font-size: .75rem; font-weight: 700; text-transform: capitalize; }
.btn { display: inline-block; margin-top: 1.25rem; background: #19b84b; color: #0b2a16; text-decoration: none; font-weight: 700; border-radius: 999px; padding: .7rem 1.4rem; }
.muted { font-size: .85rem; color: #4b4e51; margin-top: 1.5rem; }
a { color: #0b7a32; }
</style>
</head>
<body>
<main>${body}</main>
</body>
</html>`;
}

@Controller('report-page')
export class ReportPageController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get(':id')
  async preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    let report: any;
    try {
      report = await this.reportsService.getReport(id);
    } catch {
      throw new NotFoundException('Report not found');
    }
    const origin = this.origin(res);
    const url = `${origin}/r/${id}`;
    const area = report.areaName || 'your area';
    const category = String(report.category || 'community');
    const title = `${category.charAt(0).toUpperCase()}${category.slice(1)} report in ${area} · E don happen`;
    const excerpt =
      report.description.length > 180
        ? `${report.description.slice(0, 177)}…`
        : report.description;
    const description = `${excerpt} — ${report.state} report near ${area}.`;
    const body = `
<div class="card">
<span class="chip">${escapeHtml(category)}</span>
<span class="chip">${escapeHtml(report.state)}</span>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(excerpt)}</p>
<p class="muted">Area: ${escapeHtml(area)} · ${escapeHtml(String(report.confirmationsCount || 0))} confirmations · ${escapeHtml(String(report.disputesCount || 0))} disputes</p>
<a class="btn" href="${escapeHtml(`${origin}/dashboard?report=${id}`)}">Open in E don happen</a>
<p class="muted">E don happen shares community reports and does not dispatch police, fire or ambulance services.</p>
</div>`;
    res
      .set({ 'Cache-Control': 'public, max-age=60' })
      .type('html')
      .send(page(title, description, url, body));
  }

  private origin(res: Response): string {
    const req = res.req;
    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto) ||
      req.protocol ||
      'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    return `${proto}://${host}`;
  }
}
