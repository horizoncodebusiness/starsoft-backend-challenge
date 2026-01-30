#!/bin/bash
#
# Cria os tópicos do Kafka usados pela aplicação.
# Pode ser executado de forma independente quando o Kafka já estiver no ar
# (ex.: após docker compose up -d postgres redis zookeeper kafka).
# Também é chamado pelo start.sh após a infraestrutura subir.
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

TOPICS=(
  "reservation-created"
  "payment-confirmed"
  "reservation-expired"
  "seat-released"
  "cinema-dlq"
)

# Detecta qual container do Kafka está rodando
KAFKA_CONTAINER=""
if docker ps --format "{{.Names}}" 2>/dev/null | grep -q "^cinema_kafka$"; then
  KAFKA_CONTAINER="cinema_kafka"
elif docker ps --format "{{.Names}}" 2>/dev/null | grep -q "^cinema_kafka_local$"; then
  KAFKA_CONTAINER="cinema_kafka_local"
fi

if [ -z "$KAFKA_CONTAINER" ]; then
  echo "Container do Kafka não encontrado (cinema_kafka ou cinema_kafka_local)."
  echo "Certifique-se de que o Kafka está rodando antes de executar este script."
  exit 1
fi

for topic in "${TOPICS[@]}"; do
  echo "Criando tópico: $topic"
  docker exec "$KAFKA_CONTAINER" kafka-topics \
    --create \
    --if-not-exists \
    --bootstrap-server localhost:9092 \
    --topic "$topic" \
    --partitions 1 \
    --replication-factor 1 2>/dev/null || true
done

echo "Tópicos do Kafka inicializados."
