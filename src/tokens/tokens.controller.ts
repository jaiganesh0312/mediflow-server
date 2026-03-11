import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TokensService } from './tokens.service';
import { CreateTokenDto } from './dto/create-token.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Tokens')
@Controller('tokens')
export class TokensController {
    constructor(private tokensService: TokensService) { }

    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'RECEPTIONIST')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Issue token for walk-in (Receptionist/Admin)' })
    issue(@Body() dto: CreateTokenDto) {
        return this.tokensService.issueToken(dto);
    }

    @Get('queue/:doctorId')
    @ApiOperation({ summary: 'Get token queue for a doctor' })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getQueue(@Param('doctorId') doctorId: string, @Query('date') date?: string) {
        return this.tokensService.getQueue(doctorId, date);
    }

    @Get('serving/:doctorId')
    @ApiOperation({ summary: 'Get currently serving token' })
    getServing(@Param('doctorId') doctorId: string) {
        return this.tokensService.getServing(doctorId);
    }

    @Get('stats/:doctorId')
    @ApiOperation({ summary: 'Get token queue stats' })
    getStats(@Param('doctorId') doctorId: string) {
        return this.tokensService.getStats(doctorId);
    }

    @Patch(':id/call')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Call next token (Doctor/Admin)' })
    call(@Param('id') id: string) {
        return this.tokensService.callNext(id);
    }

    @Patch(':id/complete')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Complete consultation (Doctor/Admin)' })
    complete(@Param('id') id: string) {
        return this.tokensService.completeToken(id);
    }

    @Patch(':id/skip')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR', 'RECEPTIONIST')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Skip a token' })
    skip(@Param('id') id: string) {
        return this.tokensService.skipToken(id);
    }
}
