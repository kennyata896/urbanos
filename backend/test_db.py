import os
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure

# Load the .env file from the current directory
load_dotenv()

# Get the connection string
MONGO_URI = os.getenv("MONGO_URI")

print("--- Database Connection Test ---")

if not MONGO_URI:
    print("!!! FAILED: MONGO_URI not found in .env file.")
    print("!!! Please ensure a .env file exists in the /backend directory and contains your connection string.")
else:
    print(">>> Found MONGO_URI in .env file.")
    try:
        # Create a new client and connect to the server
        client = MongoClient(MONGO_URI)
        
        # The ismaster command is cheap and does not require auth.
        client.admin.command('ismaster')
        
        print(">>> SUCCESS: Successfully connected to MongoDB server!")
        print(">>> The issue is likely not your IP address or password.")

    except ConnectionFailure as e:
        print("!!! FAILED: Could not connect to MongoDB.")
        print("!!! LIKELY CAUSE: Your current IP address is not whitelisted in MongoDB Atlas.")
        print(f"!!! ERROR DETAILS: {e}")
    except Exception as e:
        print(f"!!! FAILED: An unexpected error occurred.")
        print(f"!!! ERROR DETAILS: {e}")

print("--- End of Test ---")