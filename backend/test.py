import requests
import os
from dotenv import load_dotenv

load_dotenv()

url = "https://api.sms-gate.app/3rdparty/v1/messages"

response = requests.post(
    url,
    auth=(
        os.getenv("SMSGATE_USERNAME"),
        os.getenv("SMSGATE_PASSWORD")
    ),
    json={
        "phoneNumbers": ["+918329049660"],
        "textMessage": {
            "text": "Test SMS from Yuva Saarthi. SMS Gateway is connected!"
        }
    },
    timeout=20
)

print("Status:", response.status_code)
print("Response:", response.text)