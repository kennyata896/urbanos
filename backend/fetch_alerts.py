# fetch_alerts.py
import tweepy
from pymongo import MongoClient

# Replace with your Twitter API Bearer Token
BEARER_TOKEN = "AAAAAAAAAAAAAAAAAAAAAHzl3wEAAAAAoJyC7a9qjI%2FKcMfK1PY62KL%2FzfQ%3DTykawIYEpqfcPV3almizXVrDCiszTB51gCINTfTSczb33vnJIH"

# Twitter account to fetch alerts from
ACCOUNT = "dtptraffic"

def fetch_tweets():
    client = tweepy.Client(bearer_token=BEARER_TOKEN)

    # Get latest tweets (max 5)
    tweets = client.get_users_tweets(
        id=client.get_user(username=ACCOUNT).data.id,
        max_results=5,
        tweet_fields=["created_at", "text"]
    )

    if not tweets.data:
        print("No tweets found.")
        return []

    return [t.text for t in tweets.data]


def save_to_mongo(alerts):
    print(">>> Connecting to MongoDB...")
    client = MongoClient("mongodb://localhost:27017/")
    db = client["urbanos"]
    collection = db["alerts"]

    for alert in alerts:
        collection.update_one(
            {"text": alert},
            {"$set": {"text": alert, "source": "dtptraffic"}},
            upsert=True,
        )

    print(f">>> Saved {len(alerts)} alerts to MongoDB.")


def main():
    alerts = fetch_tweets()
    if not alerts:
        print("!!! FAILED: No tweets fetched.")
        return

    print(">>> Latest Alerts:")
    for alert in alerts:
        print("-", alert)

    save_to_mongo(alerts)


if __name__ == "__main__":
    main()
