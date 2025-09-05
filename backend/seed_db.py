import json
from pymongo import MongoClient
from dotenv import load_dotenv
import os

# Load environment variables from .env file
load_dotenv()

MONGO_URI = os.getenv("MONGO_URI")

if not MONGO_URI:
    print("!!! ERROR: MONGO_URI not found in .env file.")
else:
    try:
        client = MongoClient(MONGO_URI)
        db = client.get_database("urbanoscluster")
        print(">>> Successfully connected to MongoDB.")

        # Load and insert traffic data
        with open('traffic_data.json', 'r') as f:
            traffic_data = json.load(f)
        if traffic_data:
            db.traffic.delete_many({}) # Clear old data before inserting
            db.traffic.insert_many(traffic_data)
            print(f">>> SUCCESS: Seeded {len(traffic_data)} traffic documents.")

        # Load and insert crime data
        with open('crime_data.json', 'r') as f:
            crime_data = json.load(f)
        if crime_data:
            db.crimes.delete_many({}) # Clear old data before inserting
            db.crimes.insert_many(crime_data)
            print(f">>> SUCCESS: Seeded {len(crime_data)} crime documents.")

    except Exception as e:
        print(f"!!! An error occurred: {e}")