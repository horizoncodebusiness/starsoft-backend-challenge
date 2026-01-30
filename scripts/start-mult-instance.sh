#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$PROJECT_ROOT/docker/docker-compose.mult-instance.yml"
COMPOSE_FILE_DEFAULT="$PROJECT_ROOT/docker/docker-compose.yml"

cd "$PROJECT_ROOT"

echo "=== Configurando Ambiente Multi-instância (3 backends) ==="
echo ""

echo "0. Garantindo arquivo .env..."
if [ ! -f "$PROJECT_ROOT/.env" ]; then
  cp "$PROJECT_ROOT/.env.example" "$PROJECT_ROOT/.env"
  echo "   ✅ .env criado a partir de .env.example"
else
  echo "   ℹ️  .env já existe (não sobrescrito)"
fi
echo ""

if ! command -v docker &> /dev/null; then
  echo "❌ Erro: Docker não está instalado"
  exit 1
fi

if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
  echo "❌ Erro: Docker Compose não está instalado"
  exit 1
fi

DOCKER_COMPOSE_CMD="docker-compose"
if docker compose version &> /dev/null; then
  DOCKER_COMPOSE_CMD="docker compose"
fi

echo "1. Parando containers existentes..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE_DEFAULT" down 2>/dev/null || true
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" down 2>/dev/null || true

echo ""
echo "2. Construindo imagens..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" build app1

echo ""
echo "3. Subindo serviços de infraestrutura (PostgreSQL, Redis, Kafka)..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d postgres redis zookeeper kafka

echo ""
echo "4. Aguardando serviços ficarem saudáveis..."
echo "   Aguardando PostgreSQL..."
timeout=60
elapsed=0
while ! docker exec cinema_postgres pg_isready -U postgres &> /dev/null; do
  if [ $elapsed -ge $timeout ]; then
    echo "❌ Timeout aguardando PostgreSQL"
    exit 1
  fi
  sleep 2
  elapsed=$((elapsed + 2))
done
echo "   ✅ PostgreSQL pronto"

echo "   Aguardando Redis..."
elapsed=0
while ! docker exec cinema_redis redis-cli ping &> /dev/null; do
  if [ $elapsed -ge $timeout ]; then
    echo "❌ Timeout aguardando Redis"
    exit 1
  fi
  sleep 2
  elapsed=$((elapsed + 2))
done
echo "   ✅ Redis pronto"

echo "   Aguardando Kafka..."
elapsed=0
while ! docker exec cinema_kafka kafka-broker-api-versions --bootstrap-server localhost:9092 &> /dev/null; do
  if [ $elapsed -ge $timeout ]; then
    echo "❌ Timeout aguardando Kafka"
    exit 1
  fi
  sleep 3
  elapsed=$((elapsed + 3))
done
echo "   ✅ Kafka pronto"

echo ""
echo "5. Inicializando tópicos do Kafka..."
sleep 3
"$SCRIPT_DIR/create-kafka-topics.sh" || exit 1

echo ""
echo "6. Verificando migrations..."
MIGRATION_FILES=$(find "$PROJECT_ROOT/src/migrations" -name "*.ts" -type f 2>/dev/null | wc -l)
if [ "$MIGRATION_FILES" -gt 0 ]; then
  echo "   ℹ️  Migrations encontradas. Em desenvolvimento, TypeORM usa synchronize: true"
  echo "   Para executar migrations manualmente: npm run migration:run"
else
  echo "   ℹ️  Nenhuma migration encontrada (TypeORM synchronize será usado)"
fi

echo ""
echo "7. Subindo aplicações (app1, app2, app3)..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d app1 app2 app3

echo ""
echo "8. Aguardando aplicações iniciarem..."
elapsed=0
while ! curl -s http://localhost:3001/api/sessions &> /dev/null; do
  if [ $elapsed -ge 60 ]; then
    echo "   ⚠️  Aplicação pode não estar respondendo ainda"
    break
  fi
  sleep 2
  elapsed=$((elapsed + 2))
done

echo ""
echo "=== Ambiente Multi-instância Configurado com Sucesso! ==="
echo ""
echo "📋 Serviços disponíveis:"
echo "   - Aplicação (3 instâncias):"
echo "     - app1: http://localhost:3001"
echo "     - app2: http://localhost:3002"
echo "     - app3: http://localhost:3003"
echo "   - Swagger: http://localhost:3001/api-docs (ou 3002, 3003)"
echo "   - PostgreSQL: localhost:5432"
echo "   - Redis:     localhost:6379"
echo "   - Kafka:     localhost:9092"
echo ""
echo "📊 Status dos containers:"
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" ps
echo ""
echo "📝 Para ver os logs:"
echo "   $DOCKER_COMPOSE_CMD -f $COMPOSE_FILE logs -f app1 app2 app3"
echo ""
echo "🧪 Teste de concorrência multi-instância:"
echo "   ./test/concurrency-test-multi-instance.sh"
echo ""
echo "🛑 Para parar todos os serviços:"
echo "   $DOCKER_COMPOSE_CMD -f $COMPOSE_FILE down"
echo ""
