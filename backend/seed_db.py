import json
from pymongo import MongoClient
from dotenv import load_dotenv
import os
import random

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")

if not MONGO_URI:
    print("!!! ERROR: MONGO_URI not found in .env file.")
else:
    try:
        client = MongoClient(MONGO_URI)
        db = client.get_database("urbanoscluster")
        print(">>> Successfully connected to MongoDB.")

        # Clear existing crime data
        db.crimes.delete_many({})
        print(">>> Cleared existing crime data.")

        # Create crime data spread throughout all areas
        crime_data = []
        
        # Define areas with their approximate coordinates
        areas = {
            "Kantora": [79.85, 23.22],
            "Ujarond": [79.88, 23.20],
            "Rantal": [79.91, 23.19],
            "Hatepura": [79.94, 23.18],
            "Haijiha": [79.97, 23.17],
            "Sihoda": [80.00, 23.16],
            "Gwari": [80.03, 23.15],
            "Jabalpur": [79.93, 23.18],  # Central area
            "Khulri": [79.96, 23.14],
            "Timri": [79.89, 23.12],
            "Luhari": [79.92, 23.10],
            "DHAWANTRI": [79.95, 23.08],
            "MĀGAR": [79.98, 23.06],
            "NMSI": [80.01, 23.04],
            "CANTONMENT": [79.87, 23.16],
            "OWARIGHAT": [79.90, 23.14],
            "Manqeli": [79.93, 23.12],
            "Onriya": [79.96, 23.10],
            "Sukha": [79.99, 23.08],
            "VILJAK": [80.02, 23.06],
            "SADAR": [79.89, 23.08],
            "Nimkhera": [79.92, 23.06],
            "Kosamghat": [79.95, 23.04],
            "Bhita": [79.98, 23.02],
            "Bang": [80.01, 23.00],
            "Bahid": [80.04, 22.98]
        }

        # Create crime hotspots throughout all areas
        for area_name, center_coords in areas.items():
            # Create 3-5 crime points around each area
            for i in range(random.randint(3, 5)):
                # Random offset from center (0.01-0.03 degrees)
                offset_lon = random.uniform(-0.03, 0.03)
                offset_lat = random.uniform(-0.03, 0.03)
                
                crime_coords = [
                    center_coords[0] + offset_lon,
                    center_coords[1] + offset_lat
                ]
                
                # Vary severity (1-10)
                severity = random.randint(1, 10)
                
                crime_data.append({
                    "coords": crime_coords,
                    "severity": severity,
                    "name": f"{area_name} Crime Zone {i+1}",
                    "area": area_name,
                    "type": random.choice(["theft", "assault", "robbery", "vandalism", "burglary"])
                })

        # Add specific high-crime corridors between major locations
        high_crime_corridors = [
            # Jabalpur Station to Madan Mahal Fort
            {"start": [79.93, 23.18], "end": [79.98, 23.16], "name": "Station-Fort Corridor", "severity": 9},
            # Jabalpur to Rani Durgavati Museum
            {"start": [79.93, 23.18], "end": [79.94, 23.17], "name": "Station-Museum Corridor", "severity": 8},
            # Jabalpur to Cantonment
            {"start": [79.93, 23.18], "end": [79.87, 23.16], "name": "Station-Cantonment Corridor", "severity": 7},
        ]
        
        for corridor in high_crime_corridors:
            # Create multiple points along the corridor
            for i in range(8):
                ratio = i / 7
                corridor_lon = corridor["start"][0] + ratio * (corridor["end"][0] - corridor["start"][0])
                corridor_lat = corridor["start"][1] + ratio * (corridor["end"][1] - corridor["start"][1])
                
                # Add some random variation
                corridor_lon += random.uniform(-0.005, 0.005)
                corridor_lat += random.uniform(-0.005, 0.005)
                
                crime_data.append({
                    "coords": [corridor_lon, corridor_lat],
                    "severity": corridor["severity"] + random.randint(-1, 1),
                    "name": f"{corridor['name']} Point {i+1}",
                    "area": "Corridor",
                    "type": "high_crime_area"
                })

        # Insert all crime data
        db.crimes.insert_many(crime_data)
        print(f">>> Inserted {len(crime_data)} crime documents spread throughout all areas.")
        print(">>> Crime data now covers the entire region with historical pattern.")

        # Show area coverage
        areas_covered = len(set([crime["area"] for crime in crime_data if "area" in crime]))
        print(f">>> Crime data covers {areas_covered} different areas.")

    except Exception as e:
        print(f"!!! An error occurred: {e}")