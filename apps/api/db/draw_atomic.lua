-- Atomic idempotent weighted draw script for Redis 7+
-- Guarantees zero stock oversell, daily quota enforcement, and idempotent replay
-- inside a single Redis command execution.
--
-- KEYS[1]: idempotency key   -> h5g:idemp:{activityId}:{participantId}:{idempotencyKey}
-- KEYS[2]: session drawn key -> h5g:sess_drawn:{sessionId}
-- KEYS[3]: daily quota key   -> h5g:quota:{activityId}:{participantId}:{yyyy-mm-dd}
-- KEYS[4]: prize stock hash  -> h5g:stock:{activityId} (field = prizeId, value = integer remaining)
--
-- ARGV[1]: session_id
-- ARGV[2]: idempotency_key
-- ARGV[3]: draw_id
-- ARGV[4]: max_plays_per_day (integer)
-- ARGV[5]: debit_quota ("1" to increment quota here, "0" if already debited at session creation)
-- ARGV[6]: rand_01 (uniform float in [0, 1) supplied by caller for replication determinism)
-- ARGV[7]: idemp_ttl_sec (e.g. 604800 = 7 days)
-- ARGV[8]: quota_ttl_sec (e.g. 172800 = 48 hours)
-- ARGV[9]: candidates_json -> JSON array of { "prizeId": string, "kind": "none"|"redeem_code"|"lead_capture", "weight": number }
--
-- Returns JSON string:
--   { "status": "REPLAY", "payload": <cached object> }
--   { "status": "CONFLICT", "code": "IDEMPOTENCY_CONFLICT" }
--   { "status": "REJECT", "code": "NO_PLAYS_LEFT" }
--   { "status": "OK", "drawId": string, "prizeId": string|null, "kind": string, "remainingPlaysToday": number }

local idemp_key = KEYS[1]
local sess_drawn_key = KEYS[2]
local quota_key = KEYS[3]
local stock_hash_key = KEYS[4]

local session_id = ARGV[1]
local idempotency_key = ARGV[2]
local draw_id = ARGV[3]
local max_plays = tonumber(ARGV[4])
local debit_quota = ARGV[5] == "1"
local rand_01 = tonumber(ARGV[6])
local idemp_ttl = tonumber(ARGV[7])
local quota_ttl = tonumber(ARGV[8])
local candidates = cjson.decode(ARGV[9])

-- 1. Idempotency lookup
local cached_raw = redis.call("GET", idemp_key)
if cached_raw then
  local cached = cjson.decode(cached_raw)
  if cached.sessionId ~= session_id then
    return cjson.encode({ status = "CONFLICT", code = "IDEMPOTENCY_CONFLICT" })
  end
  return cjson.encode({ status = "REPLAY", payload = cached })
end

-- 2. Ensure this session has not already been drawn with another idempotency key
local existing_sess_idemp = redis.call("GET", sess_drawn_key)
if existing_sess_idemp and existing_sess_idemp ~= idempotency_key then
  return cjson.encode({ status = "CONFLICT", code = "IDEMPOTENCY_CONFLICT" })
end

-- 3. Daily quota check (and optional atomic debit)
local used_today = tonumber(redis.call("GET", quota_key) or "0")
if debit_quota then
  if used_today >= max_plays then
    return cjson.encode({ status = "REJECT", code = "NO_PLAYS_LEFT" })
  end
  used_today = redis.call("INCR", quota_key)
  if used_today == 1 then
    redis.call("EXPIRE", quota_key, quota_ttl)
  end
end
local remaining_plays = math.max(0, max_plays - used_today)

-- 4. Build eligible weighted candidate pool from live Redis stock
local eligible = {}
local total_weight = 0
local fallback_none_id = nil

for _, prize in ipairs(candidates) do
  if prize.kind == "none" and fallback_none_id == nil then
    fallback_none_id = prize.prizeId
  end
  local weight = tonumber(prize.weight) or 0
  if weight > 0 then
    if prize.kind == "none" then
      table.insert(eligible, { prizeId = prize.prizeId, kind = prize.kind, weight = weight })
      total_weight = total_weight + weight
    else
      local stock = tonumber(redis.call("HGET", stock_hash_key, prize.prizeId) or "0")
      if stock > 0 then
        table.insert(eligible, { prizeId = prize.prizeId, kind = prize.kind, weight = weight })
        total_weight = total_weight + weight
      end
    end
  end
end

-- 5. Weighted selection + atomic stock decrement (zero oversell)
local chosen = nil
if #eligible > 0 and total_weight > 0 then
  local clamped = math.max(0, math.min(rand_01, 0.999999999999))
  local target = clamped * total_weight
  local cumulative = 0
  for _, item in ipairs(eligible) do
    cumulative = cumulative + item.weight
    if target < cumulative then
      chosen = item
      break
    end
  end
  if chosen == nil then
    chosen = eligible[#eligible]
  end
end

local result_prize_id = cjson.null
local result_kind = "none"

if chosen ~= nil then
  if chosen.kind == "none" then
    result_prize_id = chosen.prizeId
    result_kind = "none"
  else
    local after_stock = redis.call("HINCRBY", stock_hash_key, chosen.prizeId, -1)
    if after_stock < 0 then
      -- Defensive rollback: should never happen in single-threaded Lua
      redis.call("HINCRBY", stock_hash_key, chosen.prizeId, 1)
      result_prize_id = fallback_none_id or cjson.null
      result_kind = "none"
    else
      result_prize_id = chosen.prizeId
      result_kind = chosen.kind
    end
  end
elseif fallback_none_id ~= nil then
  result_prize_id = fallback_none_id
  result_kind = "none"
end

-- 6. Persist session drawn marker & idempotent result payload
local result_payload = {
  status = "OK",
  sessionId = session_id,
  drawId = draw_id,
  idempotencyKey = idempotency_key,
  prizeId = result_prize_id,
  kind = result_kind,
  remainingPlaysToday = remaining_plays,
}
local encoded = cjson.encode(result_payload)

redis.call("SET", sess_drawn_key, idempotency_key, "EX", idemp_ttl)
redis.call("SET", idemp_key, encoded, "EX", idemp_ttl)

return encoded
