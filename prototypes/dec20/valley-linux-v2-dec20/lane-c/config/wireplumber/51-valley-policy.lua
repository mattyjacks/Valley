-- Valley Linux - WirePlumber policy -> /etc/wireplumber/main.lua.d/
-- Deterministic device choice for a kiosk: the user cannot open a
-- mixer, so the ranking must be right without them.
--   Source: USB mic/headset > echo-cancelled built-in > raw built-in
--   Sink:   USB/headset > HDMI/DP > built-in speakers > null sink
-- Bluetooth ranks below wired (latency + HFP quality) but above null.

local valley_rules = {
  matches = {
    { { "node.name", "matches", "alsa_input.usb-*" } },
  },
  apply_properties = { ["priority.session"] = 2000 },
}

table.insert(alsa_monitor.rules, valley_rules)

table.insert(alsa_monitor.rules, {
  matches = {
    { { "node.name", "matches", "valley-mic-aec-source" } },
  },
  apply_properties = { ["priority.session"] = 1500 },
})

table.insert(alsa_monitor.rules, {
  matches = {
    { { "node.name", "matches", "alsa_output.usb-*" } },
    { { "node.name", "matches", "alsa_output.pci-*.hdmi-*" } },
  },
  apply_properties = { ["priority.session"] = 1800 },
})

table.insert(alsa_monitor.rules, {
  matches = {
    { { "node.name", "equals", "valley-null-sink" } },
  },
  apply_properties = { ["priority.session"] = 100 },
})

-- Never suspend the default sink/source mid-conversation; the kiosk
-- is either talking or about to. Idle suspend causes first-word clipping.
table.insert(alsa_monitor.rules, {
  matches = {
    { { "node.name", "matches", "alsa_*" } },
  },
  apply_properties = {
    ["session.suspend-timeout-seconds"] = 0,
    ["node.pause-on-idle"] = false,
  },
})
