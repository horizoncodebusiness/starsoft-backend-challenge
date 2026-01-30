#!/bin/bash

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$PROJECT_ROOT/docker/docker-compose.yml"
COMPOSE_LOCAL_FILE="$PROJECT_ROOT/docker/docker-compose.local.yml"

cd "$PROJECT_ROOT"

echo "=== Limpeza Completa do Ambiente Docker ==="
echo ""
echo "⚠️  ATENÇÃO: Este script irá remover TODOS os containers, volumes, imagens e redes relacionados ao projeto."
echo ""

read -p "Deseja continuar? (s/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Ss]$ ]]; then
  echo "Operação cancelada."
  exit 0
fi

if ! command -v docker &> /dev/null; then
  echo "❌ Erro: Docker não está instalado"
  exit 1
fi

DOCKER_COMPOSE_CMD="docker-compose"
if docker compose version &> /dev/null; then
  DOCKER_COMPOSE_CMD="docker compose"
fi

echo ""
echo "1. Parando e removendo containers do docker-compose.yml..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" down -v --remove-orphans 2>/dev/null || true

echo ""
echo "2. Parando e removendo containers do docker-compose.local.yml..."
$DOCKER_COMPOSE_CMD -f "$COMPOSE_LOCAL_FILE" down -v --remove-orphans 2>/dev/null || true

echo ""
echo "3. Parando todos os containers relacionados ao projeto..."
docker ps -a --filter "name=cinema" --format "{{.ID}}" | while read -r container_id; do
  if [ -n "$container_id" ]; then
    docker stop "$container_id" 2>/dev/null || true
    docker rm -f "$container_id" 2>/dev/null || true
  fi
done

echo ""
echo "4. Removendo todos os containers órfãos..."
docker container prune -f 2>/dev/null || true

echo ""
echo "5. Removendo volumes específicos do projeto..."
docker volume ls --format "{{.Name}}" | grep -E "(cinema|postgres_data|redis_data|starsoft)" | while read -r volume_name; do
  if [ -n "$volume_name" ]; then
    docker volume rm -f "$volume_name" 2>/dev/null || true
  fi
done

echo ""
echo "6. Removendo volumes não utilizados..."
docker volume prune -f 2>/dev/null || true

echo ""
echo "7. Removendo imagens do projeto..."
docker images --format "{{.Repository}}:{{.Tag}}" | grep -E "(cinema|docker-app|starsoft-backend)" | while read -r image; do
  if [ -n "$image" ]; then
    docker rmi -f "$image" 2>/dev/null || true
  fi
done

# Também tenta remover por ID caso tenha imagens sem tag
docker images --format "{{.ID}}" | while read -r image_id; do
  if [ -n "$image_id" ]; then
    docker rmi -f "$image_id" 2>/dev/null || true
  fi
done || true

echo ""
echo "8. Removendo imagens não utilizadas..."
docker image prune -a -f 2>/dev/null || true

echo ""
echo "9. Removendo redes não utilizadas..."
docker network prune -f 2>/dev/null || true

echo ""
echo "10. Limpando build cache..."
docker builder prune -f 2>/dev/null || true

echo ""
echo "=== Limpeza Completa Concluída ==="
echo ""
echo "✅ Todos os recursos Docker relacionados ao projeto foram removidos."
echo ""
echo "Recursos removidos:"
echo "  - Containers parados e removidos"
echo "  - Volumes removidos"
echo "  - Imagens removidas"
echo "  - Redes não utilizadas removidas"
echo "  - Build cache limpo"
echo ""
