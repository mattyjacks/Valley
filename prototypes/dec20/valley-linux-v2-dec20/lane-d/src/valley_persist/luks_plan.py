def luks_plan(device, uuid="REPLACE-WITH-UUID", tpm2_pin=False, discard=False):
    """Return ordered command plan as data. Never executes anything."""
    if not device.startswith("/dev/"): raise ValueError("device must be a /dev path")
    steps=[
      ["cryptsetup","luksFormat","--type","luks2","--cipher","aes-xts-plain64","--key-size","512",
       "--hash","sha512","--pbkdf","argon2id","--iter-time","2000","--key-slot","0",device],
      ["cryptsetup","luksAddKey","--key-slot","1",device],  # recovery key
      ["cryptsetup","luksHeaderBackup",device,"--header-backup-file","<user-chosen-location>/valley-luks-header.img"],
      ["cryptsetup","open",device,"valley-data"],  # prove unlock works
      ["cryptsetup","close","valley-data"],
    ]
    if tpm2_pin:
        steps.insert(2,["systemd-cryptenroll","--tpm2-device=auto","--tpm2-with-pin=yes",device])
    crypttab=f"valley-data UUID={uuid} none luks"+(",discard" if discard else "")
    return {"steps":steps,"crypttab":crypttab,
            "slots":{"0":"passphrase","1":"recovery","2":"tpm2+pin" if tpm2_pin else "unused"}}
