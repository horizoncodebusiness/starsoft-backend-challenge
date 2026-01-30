#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/helpers.js"
BASE_URL="http://localhost:3000/api"
SESSION_ID=""
USER_ID_1=""
USER_ID_2=""
SEAT_NUMBER="A1"

echo "=== Teste de Concorrência - Sistema de Reservas ==="
echo ""

echo "1. Criando sessão..."
SESSION_RESPONSE=$(curl -s -X POST "$BASE_URL/sessions" \
  -H "Content-Type: application/json" \
  -d '{
    "movieName": "Filme Teste",
    "roomNumber": 1,
    "startTime": "2024-12-25T19:00:00Z",
    "ticketPrice": 25.00
  }')

SESSION_ID=$(echo "$SESSION_RESPONSE" | node "$HELPER" json id)
echo "Sessão criada: $SESSION_ID"
echo ""

echo "2. Criando ou obtendo usuários..."
USER_1_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/users" \
  -H "Content-Type: application/json" \
  -d '{"email": "user1@test.com", "name": "Usuario 1"}')

HTTP_CODE_1=$(echo "$USER_1_RESPONSE" | tail -n1)
USER_1_BODY=$(echo "$USER_1_RESPONSE" | head -n-1)

if [ "$HTTP_CODE_1" == "409" ]; then
  echo "Usuário 1 já existe, buscando por email..."
  USER_1_BODY=$(curl -s -X GET "$BASE_URL/users/email/user1@test.com")
fi

USER_2_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/users" \
  -H "Content-Type: application/json" \
  -d '{"email": "user2@test.com", "name": "Usuario 2"}')

HTTP_CODE_2=$(echo "$USER_2_RESPONSE" | tail -n1)
USER_2_BODY=$(echo "$USER_2_RESPONSE" | head -n-1)

if [ "$HTTP_CODE_2" == "409" ]; then
  echo "Usuário 2 já existe, buscando por email..."
  USER_2_BODY=$(curl -s -X GET "$BASE_URL/users/email/user2@test.com")
fi

USER_ID_1=$(echo "$USER_1_BODY" | node "$HELPER" json id)
USER_ID_2=$(echo "$USER_2_BODY" | node "$HELPER" json id)

if [ -z "$USER_ID_1" ] || [ "$USER_ID_1" == "null" ]; then
  echo "Erro: Não foi possível obter ID do usuário 1"
  echo "Resposta: $USER_1_BODY"
  exit 1
fi

if [ -z "$USER_ID_2" ] || [ "$USER_ID_2" == "null" ]; then
  echo "Erro: Não foi possível obter ID do usuário 2"
  echo "Resposta: $USER_2_BODY"
  exit 1
fi

echo "Usuário 1: $USER_ID_1"
echo "Usuário 2: $USER_ID_2"
echo ""

echo "3. Criando assentos..."
SEATS_JSON=$(cat <<EOF
{
  "seats": [
    {"seatNumber": "A1", "rowNumber": "A", "columnNumber": 1},
    {"seatNumber": "A2", "rowNumber": "A", "columnNumber": 2},
    {"seatNumber": "A3", "rowNumber": "A", "columnNumber": 3},
    {"seatNumber": "A4", "rowNumber": "A", "columnNumber": 4},
    {"seatNumber": "B1", "rowNumber": "B", "columnNumber": 1},
    {"seatNumber": "B2", "rowNumber": "B", "columnNumber": 2},
    {"seatNumber": "B3", "rowNumber": "B", "columnNumber": 3},
    {"seatNumber": "B4", "rowNumber": "B", "columnNumber": 4},
    {"seatNumber": "C1", "rowNumber": "C", "columnNumber": 1},
    {"seatNumber": "C2", "rowNumber": "C", "columnNumber": 2},
    {"seatNumber": "C3", "rowNumber": "C", "columnNumber": 3},
    {"seatNumber": "C4", "rowNumber": "C", "columnNumber": 4},
    {"seatNumber": "D1", "rowNumber": "D", "columnNumber": 1},
    {"seatNumber": "D2", "rowNumber": "D", "columnNumber": 2},
    {"seatNumber": "D3", "rowNumber": "D", "columnNumber": 3},
    {"seatNumber": "D4", "rowNumber": "D", "columnNumber": 4}
  ]
}
EOF
)

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/seats" \
  -H "Content-Type: application/json" \
  -d "$SEATS_JSON" > /dev/null

echo "16 assentos criados"
echo ""

echo "4. Simulando 2 usuários tentando reservar o mesmo assento ($SEAT_NUMBER) simultaneamente..."
echo ""

IDEMPOTENCY_KEY_1=$(node "$HELPER" uuid)
IDEMPOTENCY_KEY_2=$(node "$HELPER" uuid)

TMP_FILE_1=$(mktemp)
TMP_FILE_2=$(mktemp)

curl -s -w "\n%{http_code}" -X POST "$BASE_URL/reservations" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY_1" \
  -d "{
    \"sessionId\": \"$SESSION_ID\",
    \"userId\": \"$USER_ID_1\",
    \"seatNumbers\": [\"$SEAT_NUMBER\"]
  }" > "$TMP_FILE_1" &

curl -s -w "\n%{http_code}" -X POST "$BASE_URL/reservations" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY_2" \
  -d "{
    \"sessionId\": \"$SESSION_ID\",
    \"userId\": \"$USER_ID_2\",
    \"seatNumbers\": [\"$SEAT_NUMBER\"]
  }" > "$TMP_FILE_2" &

wait

HTTP_CODE_1=$(tail -n1 "$TMP_FILE_1")
RESERVATION_1=$(head -n-1 "$TMP_FILE_1")

HTTP_CODE_2=$(tail -n1 "$TMP_FILE_2")
RESERVATION_2=$(head -n-1 "$TMP_FILE_2")

echo "Resposta Usuário 1 (HTTP $HTTP_CODE_1):"
echo "$RESERVATION_1"
echo ""
echo "Resposta Usuário 2 (HTTP $HTTP_CODE_2):"
echo "$RESERVATION_2"
echo ""

RESERVATION_ID_1=$(echo "$RESERVATION_1" | node "$HELPER" json id)
RESERVATION_ID_2=$(echo "$RESERVATION_2" | node "$HELPER" json id)

SUCCESS_COUNT=0
if [ "$HTTP_CODE_1" == "201" ] && [ ! -z "$RESERVATION_ID_1" ] && [ "$RESERVATION_ID_1" != "null" ]; then
  SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
fi
if [ "$HTTP_CODE_2" == "201" ] && [ ! -z "$RESERVATION_ID_2" ] && [ "$RESERVATION_ID_2" != "null" ]; then
  SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
fi

rm -f "$TMP_FILE_1" "$TMP_FILE_2"

echo "=== Resultado ==="
echo "Reservas criadas com sucesso: $SUCCESS_COUNT"
echo "Esperado: 1 (apenas uma reserva deve ser criada)"
echo ""

if [ $SUCCESS_COUNT -eq 1 ]; then
  echo "✅ TESTE PASSOU: Apenas 1 reserva foi criada, garantindo que nenhum assento foi vendido duas vezes"
  exit 0
else
  echo "❌ TESTE FALHOU: $SUCCESS_COUNT reservas foram criadas para o mesmo assento"
  exit 1
fi
