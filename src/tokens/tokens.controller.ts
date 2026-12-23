import { assertOwn, AuthUser } from '../auth/ownership';
import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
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

    @Get('queue/:userId')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get token queue for a user' })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getQueue(@Param('userId') userId: string, @Query('date') date?: string) {
        return this.tokensService.getQueue(userId, date);
    }

    @Get('serving/:userId')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get currently serving token' })
    getServing(@Param('userId') userId: string) {
        return this.tokensService.getServing(userId);
    }

    @Get('stats/:userId')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get token queue stats' })
    getStats(@Param('userId') userId: string) {
        return this.tokensService.getStats(userId);
    }

    @Patch(':id/call')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Call next token (User/Admin)' })
    call(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        return this.tokensService.callNext(id, req.user);
    }

    @Patch(':id/complete')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Complete consultation (User/Admin)' })
    complete(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        return this.tokensService.completeToken(id, req.user);
    }

    @Patch(':id/skip')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR', 'RECEPTIONIST')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Skip a token' })
    skip(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        return this.tokensService.skipToken(id, req.user);
    }

    @Post('next/:userId')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Call the next waiting patient' })
    next(@Param('userId') userId: string, @Req() req: { user: AuthUser }) {
        assertOwn(req.user, userId);
        return this.tokensService.callNextInQueue(userId, req.user);
    }
}
