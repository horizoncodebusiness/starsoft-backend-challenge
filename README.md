# Sistema de Venda de Ingressos

## Índice

- [Visão Geral](#visao-geral) ⭐
- [Como Rodar](#como-rodar) ⭐
- [Tecnologias Escolhidas](#tecnologias-escolhidas)
- [Arquitetura](#arquitetura)
- [Estratégias Implementadas](#estrategias-implementadas)
- [Endpoints da API](#endpoints-da-api) ⭐
- [Decisões Técnicas Detalhadas](#decisoes-tecnicas-detalhadas) ⭐
- [Scripts de Teste de Concorrência](#scripts-de-teste-de-concorrencia) ⭐
- [Testes unitários](#testes-unitarios)
- [Fluxo Completo de Teste](#fluxo-completo-de-teste)
- [Limitações Conhecidas](#limitacoes-conhecidas)
- [Melhorias](#melhorias)
- [Cenário de Alta Escala: Fila como Camada de Proteção](#cenario-de-alta-escala) ⭐
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Documentação Adicional](#documentacao-adicional)

<small>**⭐ Tópicos principais.**</small>

---

<a id="visao-geral"></a>
## Visão Geral

API REST para venda de ingressos de cinema, **preparada para múltiplos backends atrás de balanceadores de carga**. No projeto, isso é simulado com 3 instâncias rodando em portas diferentes — sem Nginx ou infra extra — para facilitar o setup e validar que os locks distribuídos (Redis) funcionam entre instâncias.

**Simples e robusto**: reserva de assentos com proteção contra concorrência (Redis + PostgreSQL + constraint UNIQUE), mensageria Kafka com retry e DLQ, idempotência, e testes de concorrência incluindo cenário multi-instância.

<a id="como-rodar"></a>
## Como Rodar

### Pré-requisitos

- **Docker e Docker Compose** instalados (`docker compose` ou `docker-compose` — ambos funcionam)
- **Node.js 20+** (para rodar os testes de concorrência e desenvolvimento local)
- **Bash** para executar os scripts (`./scripts/start.sh`, `./test/concurrency-test.sh`, etc.)
  - **Windows**: use WSL (Windows Subsystem for Linux) ou Git Bash — os scripts `.sh` não rodam no CMD/PowerShell
  - **Linux e macOS**: Bash já vem instalado; rode os scripts normalmente no terminal

### Modos de execução

O projeto pode ser executado de três formas:

| Modo | Comando | Quando usar |
|------|---------|-------------|
| **1. Single instance** | `./scripts/start.sh` | Uso normal: 1 app na porta 3000 + toda infra |
| **2. Multi-instância** | `./scripts/start-mult-instance.sh` | Valida escala real: roda 3 backends, requisições distribuídas, locks compartilhados — pronto para load balancer |
| **3. Desenvolvimento local** | `docker-compose.local.yml` + `npm run start:dev` | Infra no Docker, app rodando localmente com auto-reload |

Para parar e remover tudo: `./scripts/delete.sh`

---

### 1. Modo Single Instance

Comando único para subir toda a infra + aplicação:

```bash
./scripts/start.sh
```

O script:
- Para containers existentes
- Garante arquivo `.env` (copia de `.env.example` se não existir)
- Constrói a imagem da aplicação
- Sobe PostgreSQL, Redis, Zookeeper, Kafka
- Aguarda serviços ficarem saudáveis
- Cria tópicos do Kafka automaticamente
- Sobe a aplicação

**Serviços disponíveis**:
- **API**: `http://localhost:3000`
- **Swagger**: `http://localhost:3000/api-docs`
- PostgreSQL: `localhost:5432` | Redis: `localhost:6379` | Kafka: `localhost:9092`

---

### 2. Modo Multi-instância

Simula múltiplas instâncias do backend para validar o comportamento com locks distribuídos (Redis) entre instâncias.

```bash
./scripts/start-mult-instance.sh
```

O script sobe a mesma infraestrutura (PostgreSQL, Redis, Kafka) e **3 instâncias da aplicação** em portas distintas:

| Instância | URL |
|-----------|-----|
| app1 | `http://localhost:3001` |
| app2 | `http://localhost:3002` |
| app3 | `http://localhost:3003` |

Todas compartilham o mesmo banco e Redis. O lock por assento (`lock:seat:{id}:session:{sessionId}`) é obtido no Redis, permitindo coordenação entre as 3 instâncias.

**Teste de concorrência multi-instância** — valida que apenas 1 reserva é criada quando 100 requisições simultâneas são distribuídas entre os 3 backends:

```bash
./test/concurrency-test-multi-instance.sh
```

O script:
1. Verifica se pelo menos um backend responde
2. Cria sessão, 100 usuários e 16 assentos
3. Dispara 100 requisições simultâneas para o mesmo assento (A1), distribuídas em round-robin entre 3001, 3002 e 3003
4. Exibe cada requisição com o backend que a atendeu (`backend:3001`, `backend:3002`, `backend:3003`)
5. Valida que **apenas 1 reserva** foi criada (HTTP 201)

**Resultado esperado**: O teste passa se houver exatamente 1 sucesso (201) e as demais requisições retornarem 409 ou 429. As mensagens de erro podem variar (`"Assento(s) já reservado(s)"` ou `"Não foi possível obter lock para reserva do assento"`) conforme o timing — ambas indicam que o assento não pôde ser reservado e o sistema está correto.

---

### 3. Modo Desenvolvimento Local

Infraestrutura no Docker, aplicação rodando localmente com hot-reload:

```bash
# Terminal 1: Subir infraestrutura (use docker compose ou docker-compose)
docker compose -f docker/docker-compose.local.yml up

# Terminal 2: Rodar aplicação
npm install
npm run start:dev
```

A aplicação conecta à infra via `localhost` (portas 5432, 6379, 9092).

---

### Como popular dados iniciais

Não há seed nem script de população de dados iniciais — isso deixa o fluxo de teste mais direto. Para usar o sistema, crie os dados pela API nesta ordem: (1) **sessão**, (2) **assentos** da sessão (mínimo 16), (3) **usuários**. O fluxo completo com exemplos de `curl` está na seção **"Fluxo Completo de Teste"** mais abaixo. Os scripts de concorrência (`./test/concurrency-test.sh`, `./test/concurrency-test-100.sh` e `./test/concurrency-test-multi-instance.sh`) também criam sessão, usuários e assentos automaticamente antes de disparar as reservas.

### Variáveis de Ambiente

As principais variáveis estão em `.env.example`. Destacam-se para concorrência e reservas:

- `RESERVATION_EXPIRATION_SECONDS` (default: 30) – validade da reserva em segundos
- `RESERVATION_LOCK_TTL_SECONDS` (default: 10) – TTL do lock Redis por assento
- `RESERVATION_LOCK_MAX_RETRIES` (default: 5) – número de tentativas para adquirir o lock
- `THROTTLE_TTL` e `THROTTLE_LIMIT` – rate limiting por IP

<a id="tecnologias-escolhidas"></a>
## 📚 Tecnologias Escolhidas

- **PostgreSQL** – Transações ACID e advisory locks (`pg_advisory_xact_lock`) para serializar reservas; `SELECT FOR UPDATE` e constraint UNIQUE garantem que nenhum assento seja vendido duas vezes.
- **Redis** – Lock distribuído por assento (SET NX + TTL) e cache de idempotência; compartilhado entre instâncias para coordenação em concorrência.
- **Kafka** – Mensageria para eventos (reserva criada, pagamento confirmado, reserva expirada, assento liberado); retry com backoff e DLQ para falhas.
- **NestJS** – Estrutura modular (controllers, services, repositories), injeção de dependência, integração com TypeORM, cron e rate limit.
- **Docker & Docker Compose** – Ambiente completo (PostgreSQL, Redis, Kafka, app) com um comando (`./scripts/start.sh`).

<a id="arquitetura"></a>
## 🏗️ Arquitetura

### Visão geral (single instance)

Uma requisição passa pela API NestJS em camadas (Controller → Service → Repository) e usa três serviços externos: PostgreSQL para persistência, Redis para locks e cache, Kafka para eventos assíncronos.

```
         ┌─────────────────┐
         │     CLIENTE     │  ← Frontend, Postman, scripts de teste
         └────────┬────────┘
                  │ POST /reservations, GET /sessions, etc.
                  ▼
         ┌─────────────────┐
         │   CONTROLLERS   │  ← Recebe HTTP, valida header Idempotency-Key
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │    SERVICES     │  ← Regra de negócio, orquestra locks e reservas
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │  REPOSITORIES   │  ← Acessa banco, transações
         └────────┬────────┘
                  │
    ┌─────────────┼─────────────┐
    ▼             ▼             ▼
┌────────┐  ┌──────────┐  ┌────────┐
│Postgres│  │  Redis   │  │ Kafka  │
│ Dados  │  │ Locks +  │  │Eventos │
│        │  │  Cache   │  │        │
└────────┘  └──────────┘  └────────┘
```

| Camada       | Função principal |
|--------------|------------------|
| **Controllers** | Recebe requisições, valida header `Idempotency-Key`, retorna HTTP |
| **Services**    | Lógica de reserva: idempotência, locks Redis, chamada ao repositório |
| **Repositories**| Transações PostgreSQL, `SELECT FOR UPDATE`, constraint UNIQUE |
| **PostgreSQL**  | Sessões, assentos, reservas, vendas — fonte da verdade |
| **Redis**       | Lock por assento (evita race), cache de idempotência e disponibilidade |
| **Kafka**       | Eventos: reserva criada, pagamento confirmado, assento liberado |

---

### Visão multi-instância (3 backends)

Com 3 instâncias rodando em paralelo, as requisições são distribuídas entre elas. O Redis (compartilhado) coordena os locks — se a app1 reserva o assento A1, a app2 e app3 recebem 409 ao tentar o mesmo assento.

```
                    ┌───────────────────┐
                    │  REQUISIÇÕES HTTP │  ← Chegam de clientes ou script de teste
                    └─────────┬─────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
        ┌──────────┐   ┌──────────┐   ┌──────────┐
        │ app1     │   │ app2     │   │ app3     │  ← 3 instâncias NestJS
        │ :3001    │   │ :3002    │   │ :3003    │
        └────┬─────┘   └────┬─────┘   └────┬─────┘
             │              │              │
             └──────────────┼──────────────┘
                            │
             ┌──────────────┼──────────────┐
             ▼              ▼              ▼
        ┌────────┐    ┌──────────┐    ┌────────┐
        │Postgres│    │  Redis   │    │ Kafka  │  ← Infra compartilhada
        │(único) │    │ (único)  │    │(único) │     por todas as instâncias
        └────────┘    └──────────┘    └────────┘
```

**Por que funciona?** O lock do assento A1 fica no Redis. Qualquer uma das 3 apps que tentar reservar A1 precisa obter esse lock. A primeira consegue; as outras falham com 409. Assim, nenhum assento é vendido duas vezes, mesmo com requisições distribuídas.

### Fluxo de Reserva

O cliente envia um **POST** com sessão, usuário, assentos desejados e o header **Idempotency-Key** (UUID). O sistema processa na seguinte ordem:

1. **Idempotência (Redis + banco)**  
   Consulta o cache e o banco pela chave. Se já existir reserva com essa chave (retry ou duplo clique), devolve a mesma reserva e não cria outra.

2. **Validações**  
   Confere se a sessão e o usuário existem e se os assentos pertencem à sessão.

3. **Locks distribuídos (Redis)**  
   Tenta adquirir lock por assento (em ordem fixa para evitar deadlock). Se algum assento estiver locked por outra requisição, falha com 409.

4. **Criação da reserva (PostgreSQL)**  
   Dentro de uma transação com `SELECT FOR UPDATE`, valida novamente se os assentos estão livres, cria a reserva e os vínculos reserva–assento. Constraint UNIQUE no banco garante que não haja duplicidade mesmo em race.

5. **Pós-criação**  
   Grava o resultado no cache de idempotência, invalida o cache de disponibilidade dos assentos reservados, publica o evento `reservation-created` no Kafka e libera os locks.

6. **Resposta**  
   Retorna a reserva criada (ID, assentos, `expires_at` em 30 s). O cliente tem esse tempo para confirmar o pagamento; após isso, um cron expira a reserva e libera os assentos.

### Processamento Assíncrono

- **Eventos Kafka**: `reservation-created`, `payment-confirmed`, `reservation-expired`, `seat-released`
- **Cron Job**: Processa reservas expiradas a cada 1 segundo
- **Consumidores**: Processam eventos de forma assíncrona

<a id="estrategias-implementadas"></a>
## 🛡️ Estratégias Implementadas

### 1. Como Resolvi Race Conditions?

**Problema**: Múltiplos usuários tentando reservar o mesmo assento simultaneamente.

**Solução Multi-Camada**:

#### Camada 1: Redis Lock (Filtro Inicial)
- **Arquivo**: `src/cache/distributed-lock.service.ts` (`tryLock`, `acquireLock`)
- **Implementação**: Lock distribuído por assento com chave `lock:seat:{seatId}:session:{sessionId}`
- **TTL**: Configurável via `RESERVATION_LOCK_TTL_SECONDS` (default: 10 segundos)
- **Retry**: Configurável via `RESERVATION_LOCK_MAX_RETRIES` (default: 5), com backoff (50ms, 100ms, 200ms, 400ms, 800ms)
- **Uso**: `src/reservations/reservations.service.ts` – método `create`, antes de chamar o repositório

```typescript
// Ordena assentos para prevenir deadlock
const sortedSeatNumbers = [...createReservationDto.seatNumbers].sort();

// Adquire locks em ordem (TTL e retries vêm da config)
for (const lockKey of lockKeys) {
  const lockValue = await this.lockService.acquireLock(
    lockKey,
    this.lockTtlSeconds,
    this.lockMaxRetries,
  );
  if (!lockValue) {
    throw new ConflictException('Não foi possível obter lock para reserva do assento');
  }
}
```

#### Camada 2: PostgreSQL Transaction (Garantia Final)
- **Arquivo**: `src/reservations/reservations.repository.ts` – método `createWithSeats`
- **Implementação**:
  - Transação SERIALIZABLE com advisory locks e `SELECT FOR UPDATE ORDER BY id`
  - Validação de reservas existentes dentro da transação (`existingReservations`)
  - Constraint UNIQUE em `seat_id` na tabela `reservation_seats` (criada pelo TypeORM a partir da entidade quando `synchronize` está ativo)

```typescript
// Serializa acesso aos assentos
await queryRunner.manager.query(
  `SELECT id FROM seats WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
  [sortedSeatIds],
);

// Valida reservas existentes
const existingReservations = await queryRunner.manager.query(
  `SELECT rs.seat_id FROM reservation_seats rs
   INNER JOIN reservations r ON rs.reservation_id = r.id
   WHERE rs.seat_id = ANY($1::uuid[])
   AND r.status = $2 AND r.expires_at > NOW()`,
  [sortedSeatIds, ReservationStatus.PENDING],
);
```

#### Camada 3: Constraint UNIQUE
- **Arquivo**: `src/reservations/entities/reservation-seat.entity.ts` – `@Unique(['seat_id'])`
- **Implementação**: A constraint é criada no banco pelo TypeORM a partir da entidade (com `synchronize` em desenvolvimento). Constraint de banco previne duplicação absoluta mesmo em race conditions extremas

**Resultado**: Mesmo com 10+ requisições simultâneas para o mesmo assento, apenas 1 reserva é criada.

### 2. Como Garanti Coordenação Entre Múltiplas Instâncias?

**Problema**: Sistema precisa funcionar com múltiplas instâncias da aplicação rodando simultaneamente.

**Soluções**:

- **Locks Distribuídos via Redis**: Todas as instâncias compartilham o mesmo Redis
  - **Arquivo**: `src/cache/distributed-lock.service.ts` – comando `SET ... NX` no `tryLock`
  - Permite coordenação entre instâncias sem ponto único de falha

- **PostgreSQL como Fonte da Verdade**: Transações ACID garantem consistência final
  - **Arquivo**: `src/reservations/reservations.repository.ts` – transação SERIALIZABLE em `createWithSeats`
  - Todas as instâncias compartilham o mesmo banco de dados

- **Kafka para Eventos**: Comunicação assíncrona entre instâncias
  - **Arquivo**: `src/messaging/kafka/kafka.producer.service.ts`
  - Eventos publicados são consumidos por todas as instâncias

### 3. Como Preveni Deadlocks?

**Problema**: Usuário A reserva assentos 1 e 3, Usuário B reserva assentos 3 e 1 simultaneamente.

**Soluções**:

- **Ordenação Obrigatória de Locks**: Sempre ordenar `seatNumbers` / `seatIds` antes de adquirir locks
  - **Service**: `src/reservations/reservations.service.ts` – `sortedSeatNumbers` no método `create`
  - **Repository**: `src/reservations/reservations.repository.ts` – `sortedSeatIds` no método `createWithSeats`
  - Garante ordem consistente de aquisição de locks

- **Timeout de Locks**: TTL configurável (default 10 segundos) previne travamento indefinido
  - **Arquivo**: `src/cache/distributed-lock.service.ts` – `redis.set(key, lockValue, 'EX', ttlSeconds, 'NX')`

- **Liberação em Finally**: Garante que locks são sempre liberados mesmo em caso de erro
  - **Arquivo**: `src/reservations/reservations.service.ts` – bloco `finally` do método `create`

### 4. Como Implementei Idempotência?

**Problema**: Cliente reenvia mesma requisição por timeout/retry.

**Solução**:

- **Header Obrigatório**: `Idempotency-Key` (UUID)
  - **Arquivo**: `src/reservations/reservations.controller.ts:25-29, 35-39`
  - Validação obrigatória do header

- **Cache Redis**: Verifica cache antes de processar
  - **Arquivo**: `src/reservations/reservations.service.ts:46-53`
  - **Linhas**: 46-53 (verificação de cache)

- **Banco de Dados**: Verifica se reserva já existe com mesma chave
  - **Arquivo**: `src/reservations/reservations.service.ts:55-65`
  - **Linhas**: 55-65 (busca por idempotency key)
  - **Arquivo**: `src/reservations/entities/reservation.entity.ts:55-57`
  - **Linha**: `@Column({ type: 'varchar', length: 255, unique: true }) idempotency_key`

- **Armazenamento**: Cache do resultado por 120 segundos
  - **Arquivo**: `src/reservations/reservations.service.ts:164-168`
  - **Linhas**: 164-168 (armazenamento em cache)

### 5. Como Implementei Expiração Automática?

**Problema**: Reservas não confirmadas devem liberar assentos após 30 segundos.

**Solução**:

- **Cron Job**: Processa reservas expiradas a cada 1 segundo
  - **Arquivo**: `src/reservations/processors/reservation-expiration.processor.ts` – `@Cron('*/1 * * * * *')` chama `handleExpiredReservations()`, que delega ao `ReservationsService.expireReservations()`

- **Processamento** (em `reservations.repository.findExpiredPending` e `reservations.service.expireReservations`):
  - Busca reservas com `status = PENDING`, `expires_at < NOW()` e **criadas há mais de 5 segundos** (período de graça para evitar race com reservas recém-criadas)
  - Para cada reserva expirada: atualiza status para EXPIRED, remove linhas de `reservation_seats`, publica eventos Kafka

- **Eventos Publicados**:
  - `reservation-expired`: Quando reserva expira
  - `seat-released`: Para cada assento liberado

<a id="endpoints-da-api"></a>
## 📋 Endpoints da API

### Usuários (`/api/users`)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/users` | Criar novo usuário |
| `GET` | `/api/users` | Listar todos os usuários |
| `GET` | `/api/users/:id` | Buscar usuário por ID |
| `GET` | `/api/users/email/:email` | Buscar usuário por email |

**Exemplo de criação**:
```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "name": "João Silva"}'
```

### Sessões (`/api/sessions`)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/sessions` | Criar nova sessão |
| `GET` | `/api/sessions` | Listar todas as sessões |
| `GET` | `/api/sessions/:id` | Buscar sessão por ID |

**Exemplo de criação**:
```bash
curl -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "movieName": "Filme X",
    "roomNumber": 1,
    "startTime": "2024-12-25T19:00:00Z",
    "ticketPrice": 25.00
  }'
```

### Assentos (`/api/sessions/:sessionId/seats`)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/sessions/:sessionId/seats` | Criar assentos para uma sessão |
| `GET` | `/api/sessions/:sessionId/seats/availability` | Buscar disponibilidade em tempo real |

**Exemplo de criação**:
```bash
curl -X POST http://localhost:3000/api/sessions/{sessionId}/seats \
  -H "Content-Type: application/json" \
  -d '{
    "seats": [
      {"seatNumber": "A1", "rowNumber": "A", "columnNumber": 1},
      {"seatNumber": "A2", "rowNumber": "A", "columnNumber": 2}
    ]
  }'
```

### Reservas (`/api/reservations`)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/reservations` | Criar nova reserva |
| `GET` | `/api/reservations/:id` | Buscar reserva por ID |
| `GET` | `/api/reservations/users/:userId` | Histórico de reservas do usuário |

**Idempotency-Key (obrigatório no POST):** O cliente envia um UUID no header para identificar *esta tentativa* de reserva. Se a mesma chave for enviada de novo (retry, duplo clique), o servidor devolve a mesma reserva em vez de criar outra. Cada nova compra deve usar um UUID novo — ex.: usuário reserva assento A (UUID-1), depois reserva assento B (UUID-2) = duas reservas, duas chaves.

**Exemplo de criação** (requer header `Idempotency-Key`):
```bash
curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(node test/helpers.js uuid)" \
  -d '{
    "sessionId": "uuid-da-sessao",
    "userId": "uuid-do-usuario",
    "seatNumbers": ["A1", "A2"]
  }'
```

### Pagamentos (`/api/payments`)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/payments/confirm` | Confirmar pagamento de uma reserva |
| `GET` | `/api/payments/users/:userId/sales` | Histórico de compras do usuário |

**Exemplo de confirmação**:
```bash
curl -X POST http://localhost:3000/api/payments/confirm \
  -H "Content-Type: application/json" \
  -d '{"reservationId": "uuid-da-reserva"}'
```

<a id="decisoes-tecnicas-detalhadas"></a>
## 🔧 Decisões Técnicas Detalhadas

### 1. IDs Duplos (UUID + Sequencial)

**Problema**: Necessidade de identificação única distribuída e performance em queries.

**Solução**:
- **UUID**: Identificação única distribuída, evita problemas de sequência entre instâncias
  - **Arquivo**: `src/reservations/entities/reservation.entity.ts:19-20`
  - **Linha**: `@PrimaryGeneratedColumn('uuid') id: string;`
- **Sequencial**: IDs numéricos para vínculos otimizados e índices mais eficientes
  - **Arquivo**: `src/reservations/entities/reservation.entity.ts:22-24`
  - **Linha**: `@Generated('increment') @Column({ type: 'bigint', unique: true }) id_sequencial: number;`

**Benefícios**: 
- UUID garante unicidade em ambiente distribuído
- ID sequencial otimiza joins e índices

### 2. Tabela `reservation_seats` Separada

**Problema**: Necessidade de relacionar múltiplos assentos por reserva e prevenir duplicação.

**Solução**:
- **Arquivo**: `src/reservations/entities/reservation-seat.entity.ts` – `@Unique(['seat_id'])` e índice em `seat_id`
- O TypeORM cria a constraint no banco a partir da entidade quando `synchronize` está ativo (ex.: desenvolvimento)

**Benefícios**:
- Facilita queries de disponibilidade
- Permite múltiplos assentos por reserva
- Constraint UNIQUE previne duplicação mesmo em race conditions extremas

### 3. SELECT FOR UPDATE ORDER BY id

**Problema**: Necessidade de serializar acesso aos assentos e prevenir deadlocks.

**Solução**:
- **Arquivo**: `src/reservations/reservations.repository.ts` – método `createWithSeats`
- Query: `SELECT id FROM seats WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`
- Ordenação por ID garante ordem consistente de locks

**Benefícios**:
- Serializa acesso aos assentos garantindo ordem consistente
- Ordenação por ID previne deadlocks quando múltiplos assentos são reservados simultaneamente

### 4. Cron Job para Expiração (1 segundo)

**Problema**: Reservas não confirmadas devem expirar após 30 segundos.

**Solução**:
- **Arquivo**: `src/reservations/processors/reservation-expiration.processor.ts` – `@Cron('*/1 * * * * *')` executa a cada 1 segundo e chama `ReservationsService.expireReservations()`
- **Período de graça**: `findExpiredPending` só considera reservas com `created_at` há mais de 5 segundos, evitando expirar reservas recém-criadas e fechando a janela de race com requisições concorrentes

**Benefícios**:
- Processamento periódico garante que reservas expiram mesmo se eventos falharem
- Intervalo de 1 segundo balanceia precisão e carga do sistema

<a id="scripts-de-teste-de-concorrencia"></a>
## 🧪 Scripts de Teste de Concorrência

O projeto inclui três scripts para verificar o comportamento sob concorrência:

| Script | Modo | Cenário |
|--------|------|---------|
| `concurrency-test.sh` | Single instance | 2 usuários, 1 assento |
| `concurrency-test-100.sh` | Single instance | 100 usuários, 1 assento |
| `concurrency-test-multi-instance.sh` | Multi-instância | 100 usuários, 3 backends, 1 assento |

### Teste de Concorrência Simples (2 usuários)
O script `test/concurrency-test.sh` demonstra o fluxo completo de teste com 2 usuários disputando o mesmo assento:

```bash
./test/concurrency-test.sh
```

**O que o script faz**:
1. Cria uma sessão de cinema
2. Cria 2 usuários
3. Cria 16 assentos
4. Simula 2 requisições simultâneas para o mesmo assento
5. Verifica se apenas 1 reserva foi criada

### Teste de Carga (100 usuários)
O script `test/concurrency-test-100.sh` simula um cenário mais agressivo com 100 usuários simultâneos:

```bash
./test/concurrency-test-100.sh
```

**Cenário**:
- 100 usuários únicos
- 1 Sessão, 16 Assentos
- 100 requisições simultâneas para o assento "A1"

**Resultados Esperados**:
- **Apenas 1 reserva** com sucesso (HTTP 201).
- As demais requisições devem retornar erro `409 Conflict` (assento já reservado) ou `429 Too Many Requests` (proteção de rate limit).

**Resultado Esperado**:
```
✅ TESTE PASSOU: Apenas 1 reserva foi criada, garantindo que nenhum assento foi vendido duas vezes
```

### Teste de Concorrência Multi-instância

O script `test/concurrency-test-multi-instance.sh` valida o lock distribuído (Redis) quando requisições chegam a **3 backends diferentes**. Requer o modo multi-instância ativo (ver seção [2. Modo Multi-instância](#2-modo-multi-instância)).

```bash
./scripts/start-mult-instance.sh   # subir ambiente
./test/concurrency-test-multi-instance.sh   # executar teste
```

A saída indica qual backend atendeu cada requisição (`backend:3001`, `backend:3002`, `backend:3003`). O teste passa se apenas 1 reserva for criada.

<a id="testes-unitarios"></a>
## Testes unitários

```bash
npm test
```

Testes relevantes ao núcleo do sistema (reservas, concorrência, pagamento):

| Teste | O que garante |
|-------|----------------|
| **ReservationsService – create** | Idempotência: mesma chave retorna do cache ou do banco sem criar outra reserva. Validação de sessão, usuário e assentos. Sucesso publica evento `reservation-created`. |
| **ReservationsService – expireReservations** | Sem reservas expiradas não chama `updateStatus` (evita efeito colateral indevido). |
| **ReservationsController – create** | Exige header `Idempotency-Key`; com header e body válidos delega ao service. |
| **SalesService – confirmPayment** | Reserva inexistente → 404. Lock não adquirido → 409. Sucesso cria venda e publica `payment-confirmed`. |
| **SeatsService – create** | Mínimo 16 assentos; sessão inexistente ou assento inválido → erro. |
| **SeatsService – getAvailability** | Uso de cache e cálculo de disponibilidade quando não há cache. |

O restante (users, sessions, controllers de listagem, etc.) cobre CRUD e propagação de erros; as dependências externas são mockadas.

<a id="fluxo-completo-de-teste"></a>
## 📊 Fluxo Completo de Teste

### 1. Criar Sessão

```bash
SESSION_ID=$(curl -s -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "movieName": "Filme X",
    "roomNumber": 1,
    "startTime": "2024-12-25T19:00:00Z",
    "ticketPrice": 25.00
  }' | node test/helpers.js json id)

echo "Sessão criada: $SESSION_ID"
```

### 2. Criar Usuários

```bash
USER_ID=$(curl -s -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "name": "João Silva"}' | node test/helpers.js json id)

echo "Usuário criado: $USER_ID"
```

### 3. Criar Assentos (mínimo 16)

```bash
curl -X POST http://localhost:3000/api/sessions/$SESSION_ID/seats \
  -H "Content-Type: application/json" \
  -d '{
    "seats": [
      {"seatNumber": "A1", "rowNumber": "A", "columnNumber": 1},
      {"seatNumber": "A2", "rowNumber": "A", "columnNumber": 2},
      ...
    ]
  }'
```

### 4. Simular Concorrência

Execute o script de teste:
```bash
./test/concurrency-test.sh
```

Ou simule manualmente 2 requisições simultâneas:
```bash
# Terminal 1
curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(node test/helpers.js uuid)" \
  -d '{"sessionId": "...", "userId": "...", "seatNumbers": ["A1"]}' &

# Terminal 2 (executar ao mesmo tempo)
curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(node test/helpers.js uuid)" \
  -d '{"sessionId": "...", "userId": "...", "seatNumbers": ["A1"]}'
```

### 5. Verificar Reservas Criadas

```bash
curl http://localhost:3000/api/reservations/users/$USER_ID
```

### 6. Confirmar Pagamento

```bash
RESERVATION_ID="uuid-da-reserva"

curl -X POST http://localhost:3000/api/payments/confirm \
  -H "Content-Type: application/json" \
  -d "{\"reservationId\": \"$RESERVATION_ID\"}"
```

<a id="limitacoes-conhecidas"></a>
## ⚠️ Limitações Conhecidas

- **Testes de Integração/Concorrência**: Existe apenas o script manual `test/concurrency-test.sh`; testes e2e automatizados (Jest) não estão configurados.
- **Processamento em Batch**: Mensagens Kafka são processadas uma a uma, não em lotes.
- **Cache de disponibilidade**: TTL de 1 s; em picos pode haver janela curta em que o cache não reflete a última reserva/liberação.

<a id="melhorias"></a>
## 🚀 Melhorias

- **Idempotência em confirmar pagamento**: Chave de idempotência no payload ou header para evitar venda duplicada em retry.
- **Uso de `id_sequencial` como FK e UUID como id público**: O `id_sequencial` foi acrescentado depois; hoje as FKs e joins usam UUID (`id`). Uma melhoria seria usar o sequencial como chave interna (FKs, `ORDER BY`, índices), com ganho em desempenho de joins e ordenação (bigint 8 bytes, índice mais denso), e manter o UUID apenas como identificador público na API (exposto nas URLs/respostas), sem uso em relações no banco.

<a id="cenario-de-alta-escala"></a>
## 📈 Cenário de Alta Escala: Fila como Camada de Proteção

A aplicação atual garante **concorrência correta**: com Redis + PostgreSQL + locks, apenas uma reserva é criada quando múltiplos usuários disputam o mesmo assento. Porém, esse modelo teria **dificuldade para escalar** em cenários de milhões de requisições.

**O gargalo é o banco de dados.** Ele é a camada mais sensível: possui limites de I/O, connection pool, CPU e disco. Mesmo com escalonamento **vertical** (servidor maior) ou **horizontal** (mais réplicas para leitura), as **escritas** de reservas precisam ser serializadas e, em picos extremos, o banco não aguenta ser o "muro" que absorve toda a carga — não pode receber milhões de transações simultâneas.

Uma solução mais complexa, porém **mais escalável**, seria colocar uma **fila em primeiro lugar**:

1. O cliente solicita a reserva e recebe imediatamente uma **senha** (posição na fila), sem processar ainda.
2. As requisições são **enfileiradas** (Kafka, Redis, RabbitMQ, etc.).
3. **Workers em background** consomem a fila e processam uma reserva por vez (ou em lotes controlados), no ritmo que o banco suporta.
4. O usuário consulta o status pela senha ou é notificado quando a reserva for criada.

Assim, milhões de requisições são **absorvidas pela fila**; o banco recebe apenas o fluxo que consegue processar. A fila atua como amortecedor e protege a camada crítica. Esse padrão é usado em sistemas reais de venda de ingressos e eventos de alta demanda.

<a id="estrutura-do-projeto"></a>
## 📁 Estrutura do Projeto

```
src/
├── config/          # Configurações (banco, Redis, Kafka)
├── common/          # Utilitários compartilhados (filters)
├── migrations/      # Migrações TypeORM (opcional; em dev o schema vem do synchronize)
├── sessions/        # Módulo de sessões
├── seats/           # Módulo de assentos
├── reservations/    # Módulo de reservas (com controle de concorrência)
│   ├── processors/  # Processadores de eventos (expiração)
│   └── entities/    # Entidades (Reservation, ReservationSeat)
├── sales/           # Módulo de vendas/pagamentos
├── users/           # Módulo de usuários
├── messaging/       # Integração Kafka (producer/consumer)
│   ├── events/      # Definições de eventos
│   └── kafka/       # Serviços Kafka
├── cache/           # Serviços Redis (cache e locks)
└── logger/          # Configuração de logging estruturado
```

<a id="documentacao-adicional"></a>
## 📝 Documentação Adicional

- **Swagger UI**: Acesse `http://localhost:3000/api-docs` 