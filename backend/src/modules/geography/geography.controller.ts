import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  GeographyReverseQueryDto,
  GeographySearchQueryDto,
} from './dto/geography.dto.js';
import { GeographyService } from './geography.service.js';

@ApiTags('geography')
@Controller('geography')
export class GeographyController {
  constructor(private readonly geography: GeographyService) {}

  @Get('status')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'National geography dataset coverage' })
  status() {
    return this.geography.stats();
  }

  @Get('states')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'List all Nigerian states and the FCT' })
  states() {
    return this.geography.listStates();
  }

  @Get('states/:code')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'Get a state by code or slug' })
  @ApiNotFoundResponse({ description: 'State not found' })
  state(@Param('code') code: string) {
    return this.geography.getState(code);
  }

  @Get('states/:code/lgas')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'List LGAs in a state' })
  @ApiNotFoundResponse({ description: 'State not found' })
  lgas(@Param('code') code: string) {
    return this.geography.listLgas(code);
  }

  @Get('lgas/:id')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'Get an LGA by INEC geography code' })
  @ApiNotFoundResponse({ description: 'LGA not found' })
  lga(@Param('id') id: string) {
    return this.geography.getLga(id);
  }

  @Get('lgas/:id/wards')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'List wards in an LGA' })
  @ApiNotFoundResponse({ description: 'LGA not found' })
  wards(@Param('id') id: string) {
    return this.geography.listWards(id);
  }

  @Get('search')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'Search states, LGAs, and wards' })
  @ApiOkResponse({ description: 'Ranked geography matches' })
  search(@Query() query: GeographySearchQueryDto) {
    return this.geography.search(query.q, query.limit);
  }

  @Get('reverse')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'Find the nearest LGA centroid' })
  reverse(@Query() query: GeographyReverseQueryDto) {
    const lga = this.geography.nearestLga(
      query.lat,
      query.lng,
      query.maxDistanceKm,
    );
    return lga ? { lga } : { lga: null };
  }
}
