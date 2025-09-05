import os
import json
from flask import Flask, jsonify, request, Response
from flask_cors import CORS
import requests
from math import radians, sin, cos, sqrt, atan2
from pymongo import MongoClient
from bson import json_util
from dotenv import load_dotenv
import sys

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# --- Final, Working MongoDB Configuration ---
try:
    MONGO_URI = os.getenv("MONGO_URI")
    client = MongoClient(MONGO_URI)
    # The ismaster command is a simple way to verify a connection.
    client.admin.command('ismaster')
    db = client.get_database("urbanoscluster") # Ensure this matches your database name
    print(">>> SUCCESS: Successfully connected to MongoDB.")
except Exception as e:
    print(f"!!! CRITICAL: Could not connect to MongoDB. {e}")
    sys.exit(1)

# --- Helper Functions ---
def haversine(lon1, lat1, lon2, lat2):
    R = 6371.0
    lon1, lat1, lon2, lat2 = map(radians, [lon1, lat1, lon2, lat2])
    dlon = lon2 - lon1
    dlat = lat2 - lat1
    a = sin(dlat / 2)**2 + cos(lat1) * cos(lat2) * sin(dlon / 2)**2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))
    return (R * c) * 1000

def get_osrm_route(start_coords, end_coords):
    start_lon, start_lat = start_coords
    end_lon, end_lat = end_coords
    url = f"http://router.project-osrm.org/route/v1/driving/{start_lon},{start_lat};{end_lon},{end_lat}?geometries=geojson"
    response = requests.get(url)
    response.raise_for_status()
    data = response.json()['routes'][0]
    return {"geometry": data['geometry'], "distance": data['distance'], "duration": data['duration']}

# --- API Endpoints ---

@app.route("/api/locations")
def get_locations():
    with open('locations.json', 'r') as f:
        return jsonify(json.load(f))

@app.route("/api/hazard-heatmap")
def get_hazard_heatmap():
    try:
        hazards = list(db.hazards.find())
        features = [{"type": "Feature", "properties": {"risk": h.get('risk', 5)}, "geometry": {"type": "Point", "coordinates": h['coords']}} for h in hazards if 'coords' in h]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype='application/json')
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/traffic-heatmap")
def get_traffic_heatmap():
    try:
        traffic_points = list(db.traffic.find())
        features = [{"type": "Feature", "properties": {"congestion": t.get('congestion', 1)}, "geometry": {"type": "Point", "coordinates": t['coords']}} for t in traffic_points if 'coords' in t]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype='application/json')
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/crime-heatmap")
def get_crime_heatmap():
    try:
        crime_points = list(db.crimes.find())
        features = [{"type": "Feature", "properties": {"severity": c.get('severity', 1)}, "geometry": {"type": "Point", "coordinates": c['coords']}} for c in crime_points if 'coords' in c]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype='application/json')
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/report-hazard", methods=['POST'])
def report_hazard():
    try:
        data = request.get_json()
        if not data or 'coords' not in data or 'type' not in data:
            return jsonify({"error": "Invalid report data"}), 400
        new_hazard = {"coords": data['coords'], "type": data['type'], "description": data.get('description', ''), "risk": 7}
        db.hazards.insert_one(new_hazard)
        return jsonify({"message": "Hazard reported successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/fast-route")
def get_fast_route():
    start_lon, start_lat = request.args.get('start_lon'), request.args.get('start_lat')
    end_lon, end_lat = request.args.get('end_lon'), request.args.get('end_lat')
    try:
        route = get_osrm_route((start_lon, start_lat), (end_lon, end_lat))
        return jsonify(route)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/safe-route")
def get_safe_route():
    start_lon, start_lat = request.args.get('start_lon'), request.args.get('start_lat')
    end_lon, end_lat = request.args.get('end_lon'), request.args.get('end_lat')
    try:
        fast_route_data = get_osrm_route((start_lon, start_lat), (end_lon, end_lat))
        crime_zones = list(db.crimes.find())
        is_unsafe = False
        for route_coord in fast_route_data['geometry']['coordinates']:
            for zone in crime_zones:
                if zone.get('severity', 0) >= 7 and 'coords' in zone:
                    distance = haversine(route_coord[0], route_coord[1], zone['coords'][0], zone['coords'][1])
                    if distance < 300:
                        is_unsafe = True
                        break
            if is_unsafe:
                break
        if is_unsafe:
            with open('safe-route.json', 'r') as f:
                safe_route_geometry = json.load(f)
            return jsonify({ "geometry": safe_route_geometry, "distance": fast_route_data['distance'], "duration": fast_route_data['duration'] })
        else:
            return jsonify(fast_route_data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)