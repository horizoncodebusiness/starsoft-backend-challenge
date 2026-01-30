#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/helpers.js"
BASE_URLS=("http://localhost:3001/api" "http://localhost:3002/api" "http://localhost:3003/api")
SETUP_URL="${BASE_URLS[0]}"
SESSION_ID=""
SEAT_NUMBER="A1"
TOTAL_USERS=100
USERS_FILE=$(mktemp)

echo "=== Teste de Concorrência Multi-instância (100 Usuários, 3 backends) ==="
echo ""

echo "0. Verificando se os backends estão disponíveis..."
API_OK=false
for url in "${BASE_URLS[@]}"; do
  if curl -s -o /dev/null -w "%{http_code}" "$url/sessions" | grep -q "200\|201\|404"; then
    API_OK=true
    echo "   ✅ Backend respondendo: $url"
    break
  fi
done

if [ "$API_OK" = false ]; then
  echo "   ❌ Nenhum backend respondeu em ${BASE_URLS[*]}"
  echo "   Execute primeiro: ./scripts/start-mult-instance.sh"
  exit 1
fi
echo ""

echo "1. Criando sessão..."
SESSION_RESPONSE=$(curl -s -X POST "$SETUP_URL/sessions" \
  -H "Content-Type: application/json" \
  -d '{
    "movieName": "Filme Teste Multi-instancia",
    "roomNumber": 1,
    "startTime": "2025-12-25T20:00:00Z",
    "ticketPrice": 50.00
  }')

SESSION_ID=$(echo "$SESSION_RESPONSE" | node "$HELPER" json id)
if [ -z "$SESSION_ID" ] || [ "$SESSION_ID" = "null" ]; then
  echo "   ❌ Erro ao criar sessão: $SESSION_RESPONSE"
  exit 1
fi
echo "Sessão criada: $SESSION_ID"
echo ""

echo "2. Criando $TOTAL_USERS usuários..."
for i in $(seq 1 $TOTAL_USERS); do
    EMAIL="multi_user_$(date +%s)_${i}@test.com"
    NAME="User Multi $i"

    USER_ID=$(curl -s -X POST "$SETUP_URL/users" \
      -H "Content-Type: application/json" \
      -d "{\"email\": \"$EMAIL\", \"name\": \"$NAME\"}" | node "$HELPER" json id)

    if [ "$USER_ID" != "null" ] && [ ! -z "$USER_ID" ]; then
        echo "$USER_ID" >> "$USERS_FILE"
    else
        echo "Falha ao criar usuário $i"
    fi
    if (( i % 10 == 0 )); then echo -n "$i... "; fi
done
echo ""
USER_COUNT=$(wc -l < "$USERS_FILE")
echo "$USER_COUNT usuários criados/identificados."
echo ""

echo "3. Criando assentos..."
SEATS_JSON=$(cat <<EOF
{
  "seats": [
    {"seatNumber": "A1", "rowNumber": "A", "columnNumber": 1},
    {"seatNumber": "A2", "rowNumber": "A", "columnNumber": 2},
    {"seatNumber": "A3", "rowNumber": "A", "columnNumber": 3},
    {"seatNumber": "A4", "rowNumber": "A", "columnNumber": 4},
    {"seatNumber": "A5", "rowNumber": "A", "columnNumber": 5},
    {"seatNumber": "A6", "rowNumber": "A", "columnNumber": 6},
    {"seatNumber": "A7", "rowNumber": "A", "columnNumber": 7},
    {"seatNumber": "A8", "rowNumber": "A", "columnNumber": 8},
    {"seatNumber": "B1", "rowNumber": "B", "columnNumber": 1},
    {"seatNumber": "B2", "rowNumber": "B", "columnNumber": 2},
    {"seatNumber": "B3", "rowNumber": "B", "columnNumber": 3},
    {"seatNumber": "B4", "rowNumber": "B", "columnNumber": 4},
    {"seatNumber": "B5", "rowNumber": "B", "columnNumber": 5},
    {"seatNumber": "B6", "rowNumber": "B", "columnNumber": 6},
    {"seatNumber": "B7", "rowNumber": "B", "columnNumber": 7},
    {"seatNumber": "B8", "rowNumber": "B", "columnNumber": 8}
  ]
}
EOF
)

curl -s -X POST "$SETUP_URL/sessions/$SESSION_ID/seats" \
  -H "Content-Type: application/json" \
  -d "$SEATS_JSON" > /dev/null

echo "16 assentos criados."
echo ""

echo "4. Disparando $USER_COUNT requisições simultâneas para o assento $SEAT_NUMBER (distribuídas entre 3 backends)..."

RESULTS_DIR=$(mktemp -d)
URL_COUNT=${#BASE_URLS[@]}

i=0
while read -r USER_ID; do
    i=$((i + 1))
    IDEMPOTENCY_KEY=$(node "$HELPER" uuid)
    idx=$(( (i - 1) % URL_COUNT ))
    BASE_URL="${BASE_URLS[$idx]}"

    curl -s -w "\n%{http_code}" -X POST "$BASE_URL/reservations" \
      -H "Content-Type: application/json" \
      -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
      -d "{
        \"sessionId\": \"$SESSION_ID\",
        \"userId\": \"$USER_ID\",
        \"seatNumbers\": [\"$SEAT_NUMBER\"]
      }" > "$RESULTS_DIR/result_$i" &
done < "$USERS_FILE"

echo "Aguardando conclusão das requisições..."
wait
echo "Todas as requisições concluídas."
echo ""

SUCCESS_COUNT=0
CONFLICT_COUNT=0
THROTTLE_COUNT=0
ERROR_COUNT=0
RESERVATION_IDS_FILE=$(mktemp)

echo "=== Retornos de reserva (todas as requisições) ==="
echo ""

i=0
for f in $(ls -v "$RESULTS_DIR"/result_* 2>/dev/null); do
    i=$((i + 1))
    idx=$(( (i - 1) % URL_COUNT ))
    BACKEND_PORT=$(( 3001 + idx ))
    HTTP_CODE=$(tail -n1 "$f")
    BODY=$(head -n-1 "$f")
    LINE=""

    if [ "$HTTP_CODE" == "201" ]; then
        SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
        RESERVATION_ID=$(echo "$BODY" | node "$HELPER" json id)
        LINE="Requisição $i | backend:${BACKEND_PORT} | HTTP $HTTP_CODE | reservation_id: $RESERVATION_ID"
        if [ -n "$RESERVATION_ID" ] && [ "$RESERVATION_ID" != "null" ]; then
            echo "$RESERVATION_ID" >> "$RESERVATION_IDS_FILE"
        fi
    elif [ "$HTTP_CODE" == "409" ]; then
        CONFLICT_COUNT=$((CONFLICT_COUNT + 1))
        MSG=$(echo "$BODY" | node "$HELPER" json message error | head -c 80)
        LINE="Requisição $i | backend:${BACKEND_PORT} | HTTP $HTTP_CODE | $MSG"
    elif [ "$HTTP_CODE" == "429" ]; then
        THROTTLE_COUNT=$((THROTTLE_COUNT + 1))
        LINE="Requisição $i | backend:${BACKEND_PORT} | HTTP $HTTP_CODE | Rate limited"
    else
        ERROR_COUNT=$((ERROR_COUNT + 1))
        MSG=$(echo "$BODY" | node "$HELPER" json message error | head -c 80)
        LINE="Requisição $i | backend:${BACKEND_PORT} | HTTP $HTTP_CODE | $MSG"
    fi
    echo "$LINE"
done

echo ""
echo "=== IDs das reservas criadas (HTTP 201) ==="
if [ -s "$RESERVATION_IDS_FILE" ]; then
    sort -u "$RESERVATION_IDS_FILE" | while read -r rid; do
        COUNT=$(grep -cFx "$rid" "$RESERVATION_IDS_FILE" 2>/dev/null || echo 0)
        echo "  $rid (retornado em $COUNT resposta(s))"
    done
else
    echo "  (nenhuma)"
fi
echo ""

rm -f "$USERS_FILE" "$RESERVATION_IDS_FILE"
rm -rf "$RESULTS_DIR"

echo "=== Resultado ==="
echo "Total de requisições: $USER_COUNT (distribuídas entre 3 backends)"
echo "Sucessos (201): $SUCCESS_COUNT"
echo "Conflitos (409): $CONFLICT_COUNT"
echo "Rate Limited (429): $THROTTLE_COUNT"
echo "Outros Erros: $ERROR_COUNT"
echo ""

if [ $SUCCESS_COUNT -eq 1 ]; then
    echo "✅ TESTE PASSOU: Apenas 1 reserva foi criada com requisições em 3 backends."
    if [ $THROTTLE_COUNT -gt 0 ]; then
        echo "ℹ️  Nota: Alguns usuários foram limitados pelo rate limiter."
    fi
    exit 0
else
    echo "❌ TESTE FALHOU: $SUCCESS_COUNT reservas foram criadas (esperado: 1)."
    exit 1
fi
