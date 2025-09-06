from pymongo import MongoClient
import os
from dotenv import load_dotenv

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
client = MongoClient(MONGO_URI)
db = client.get_database("urbanoscluster")

# Move crimes slightly north (0.02 ~ 2km)
for crime in db.crimes.find():
    if "coords" in crime:
        new_coords = [crime["coords"][0], crime["coords"][1] + 0.02]
        db.crimes.update_one({"_id": crime["_id"]}, {"$set": {"coords": new_coords}})

print("✅ Crime zones moved north successfully.")
