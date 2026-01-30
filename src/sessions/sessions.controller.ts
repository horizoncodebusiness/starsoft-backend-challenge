import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { Session } from './entities/session.entity';

@ApiTags('sessions')
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar nova sessão de cinema' })
  @ApiResponse({ status: 201, description: 'Sessão criada com sucesso', type: Session })
  async create(@Body() createSessionDto: CreateSessionDto): Promise<Session> {
    return this.sessionsService.create(createSessionDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas as sessões' })
  @ApiResponse({ status: 200, description: 'Lista de sessões', type: [Session] })
  async findAll(): Promise<Session[]> {
    return this.sessionsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar sessão por ID' })
  @ApiResponse({ status: 200, description: 'Sessão encontrada', type: Session })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada' })
  async findOne(@Param('id') id: string): Promise<Session> {
    return this.sessionsService.findById(id);
  }
}
