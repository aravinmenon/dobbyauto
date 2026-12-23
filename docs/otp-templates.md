# TN Ride OTP templates

Use these as the approved WhatsApp and SMS templates. Submit the SMS copy for DLT approval before `NOTIFY_MODE=live`.

## WhatsApp authentication template

Name: `tn_ride_otp`

```
{{1}} is your TN Ride trip OTP. Do not share it with anyone except your driver at pickup.
```

Button: Copy code

## WhatsApp utility template

Name: `tn_ride_booking`

```
TN Ride booking {{1}}
Driver: {{2}}
Phone: {{3}}
Vehicle: {{4}}
Pickup: {{5}}
Drop: {{6}}
Time: {{7}}
Fare: Rs.{{8}}
OTP: {{9}}
```

The driver utility template must omit the OTP:

```
TN Ride booking {{1}}
Pickup: {{2}}
Drop: {{3}}
Fare: Rs.{{4}}
Customer: {{5}} {{6}}
Ask the customer for the trip OTP at pickup.
```

## SMS / DLT template

Sender ID example: `TNRIDE`

```
TN Ride booking {#var#}: {#var#} ({#var#}) accepted. Driver {#var#}. Pickup {#var#}. Drop {#var#}. Fare Rs.{#var#}. OTP {#var#}.
```

Map the same variables in MSG91 Flow and set:

- `MSG91_TEMPLATE_ID` for booking alerts
- `MSG91_OTP_TEMPLATE_ID` for OTP-only messages

## Connect real providers

1. Keep `NOTIFY_MODE=mock` while developing. OTP messages print in the backend console.
2. Create a Meta WhatsApp Cloud app, add `9597072006` as a test recipient, and approve the templates above.
3. Create at least one India SMS provider: MSG91 + DLT, Fast2SMS OTP, 2Factor, SMSGate, or SendSMSnow.
4. Set the matching keys in `.env` or in the Render service Environment page:

```
NOTIFY_MODE=live
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_OTP_TEMPLATE_NAME=tn_ride_otp
WHATSAPP_TEMPLATE_NAME=tn_ride_booking
MSG91_AUTH_KEY=
MSG91_TEMPLATE_ID=
MSG91_OTP_TEMPLATE_ID=
FAST2SMS_API_KEY=
FAST2SMS_OTP_ID=
TWOFACTOR_API_KEY=
SMSGATE_USERNAME=
SMSGATE_PASSWORD=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
CALLMEBOT_API_KEY=
CALLMEBOT_PHONE=9597072006
```

5. Restart or redeploy. Live mode tries every configured SMS provider, then every configured WhatsApp provider. If one channel fails, the other still sends, the failure is logged, and the send is retried once.
