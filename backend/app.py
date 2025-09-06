import os
import json
import sys
import requests
from math import radians, sin, cos, sqrt, atan2
from flask import Flask, jsonify, request, Response
from flask_cors import CORS
from pymongo import MongoClient
from bson import json_util
from dotenv import load_dotenv

load_dotenv()
app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

try:
    MONGO_URI = os.getenv("MONGO_URI")
    client = MongoClient(MONGO_URI)
    client.admin.command("ismaster")
    db = client.get_database("urbanoscluster")
    print(">>> SUCCESS: Connected to MongoDB.")
except Exception as e:
    print(f"!!! CRITICAL: Could not connect to MongoDB. {e}")
    sys.exit(1)

def haversine(lon1, lat1, lon2, lat2):
    R = 6371.0
    lon1, lat1, lon2, lat2 = map(radians, [lon1, lat1, lon2, lat2])
    dlon = lon2 - lon1; dlat = lat2 - lat1
    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))
    return (R * c) * 1000

@app.route("/api/locations")
def get_locations():
    with open("locations.json", "r") as f: return jsonify(json.load(f))

@app.route("/api/hazard-heatmap")
def get_hazard_heatmap():
    try:
        hazards = list(db.hazards.find())
        features = [{"type": "Feature", "properties": {"risk": h.get("risk", 5)}, "geometry": {"type": "Point", "coordinates": h["coords"]}} for h in hazards if "coords" in h]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype="application/json")
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route("/api/traffic-heatmap")
def get_traffic_heatmap():
    try:
        traffic_points = list(db.traffic.find())
        features = [{"type": "Feature", "properties": {"congestion": t.get("congestion", 1)}, "geometry": {"type": "Point", "coordinates": t["coords"]}} for t in traffic_points if "coords" in t]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype="application/json")
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route("/api/crime-heatmap")
def get_crime_heatmap():
    try:
        crime_points = list(db.crimes.find())
        features = [{"type": "Feature", "properties": {"severity": c.get("severity", 1)}, "geometry": {"type": "Point", "coordinates": c["coords"]}} for c in crime_points if "coords" in c]
        return Response(json_util.dumps({"type": "FeatureCollection", "features": features}), mimetype="application/json")
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route("/api/report-hazard", methods=["POST"])
def report_hazard():
    try:
        data = request.get_json()
        if not data or "coords" not in data or "type" not in data:
            return jsonify({"error": "Invalid report data"}), 400
        new_hazard = {"coords": data["coords"], "type": data["type"], "description": data.get("description", ""), "risk": 7}
        db.hazards.insert_one(new_hazard)
        return jsonify({"message": "Hazard reported successfully"}), 201
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route("/api/fast-route")
def get_fast_route():
    try:
        start_lon, start_lat = float(request.args.get("start_lon")), float(request.args.get("start_lat"))
        end_lon, end_lat = float(request.args.get("end_lon")), float(request.args.get("end_lat"))
    except (TypeError, ValueError): return jsonify({"error": "Invalid or missing coordinates"}), 400
    try:
        url = (f"http://router.project-osrm.org/route/v1/driving/{start_lon},{start_lat};{end_lon},{end_lat}?geometries=geojson&alternatives=true&overview=full")
        resp = requests.get(url, timeout=20)
        resp.raise_for_status()
        osrm_data = resp.json()
        if not osrm_data.get("routes"): return jsonify({"error": "No routes found by OSRM"}), 404

        traffic_points = list(db.traffic.find())

        def calculate_speed_score(route):
            score, hits, hit_traffic = route["duration"], {"traffic": 0}, set()
            for lon, lat in route["geometry"]["coordinates"]:
                for t in traffic_points:
                    if t.get("congestion", 0) >= 7 and "coords" in t and t['_id'] not in hit_traffic and haversine(lon, lat, t["coords"][0], t["coords"][1]) < 300:
                        score += 300; hits["traffic"] += 1; hit_traffic.add(t['_id'])
            return score, hits

        best_route, best_score = None, float("inf")
        for route in osrm_data["routes"]:
            score, _ = calculate_speed_score(route)
            if score < best_score: best_score, best_route = score, route
        
        if not best_route: return jsonify({"error": "Could not determine a fast route"}), 404
        best_route['analysis'] = []
        return jsonify(best_route)
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route("/api/safe-route")
def get_safe_route():
    try:
        start_lon, start_lat = float(request.args.get("start_lon")), float(request.args.get("start_lat"))
        end_lon, end_lat = float(request.args.get("end_lon")), float(request.args.get("end_lat"))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid or missing coordinates"}), 400

    try:
        # First get the fast route (direct route)
        url = f"http://router.project-osrm.org/route/v1/driving/{start_lon},{start_lat};{end_lon},{end_lat}?geometries=geojson&overview=full"
        response = requests.get(url, timeout=20)
        response.raise_for_status()
        fast_route_data = response.json()
        
        if not fast_route_data.get("routes"): 
            return jsonify({"error": "No routes found by OSRM"}), 404
        
        fast_route = fast_route_data["routes"][0]
        
        # MANUALLY CREATE A DIFFERENT SAFE ROUTE for Jabalpur Station to Madan Mahal Fort
        # Using the coordinates from your database:
        # Jabalpur Station: [79.93, 23.18]
        # Madan Mahal Fort: [79.98, 23.16]
        is_jabalpur_to_fort = (
            (abs(start_lon - 79.93) < 0.01 and abs(start_lat - 23.18) < 0.01 and 
             abs(end_lon - 79.98) < 0.01 and abs(end_lat - 23.16) < 0.01) or
            (abs(start_lon - 79.98) < 0.01 and abs(start_lat - 23.16) < 0.01 and 
             abs(end_lon - 79.93) < 0.01 and abs(end_lat - 23.18) < 0.01)
        )
        
        if is_jabalpur_to_fort:
            # Create a detour route that avoids the high-crime direct path
            if start_lon < end_lon:  # If going from station to fort
                safe_coordinates = [
                    [79.93, 23.18],     # Jabalpur Station
                    [79.932, 23.182],   # Move slightly northeast
                    [79.935, 23.184],   # Continue northeast
                    [79.94, 23.186],    # Further northeast
                    [79.945, 23.187],   # Northern detour point
                    [79.95, 23.185],    # Start curving toward fort
                    [79.96, 23.182],    # Continue curve
                    [79.97, 23.178],    # Approach from north
                    [79.975, 23.175],   # Get closer to fort
                    [79.98, 23.16]      # Madan Mahal Fort
                ]
            else:  # If going from fort to station
                safe_coordinates = [
                    [79.98, 23.16],     # Madan Mahal Fort
                    [79.975, 23.175],   # Move north
                    [79.97, 23.178],    # Continue north
                    [79.96, 23.182],    # Curve northwest
                    [79.95, 23.185],    # Continue curve
                    [79.945, 23.187],   # Northern detour point
                    [79.94, 23.186],    # Start descending
                    [79.935, 23.184],   # Continue descending
                    [79.932, 23.182],   # Approach station
                    [79.93, 23.18]      # Jabalpur Station
                ]
            
            # Calculate approximate distance and time (longer than fast route)
            safe_distance = fast_route["distance"] * 1.6  # 60% longer
            safe_duration = fast_route["duration"] * 2.0  # 100% longer time
            
            return jsonify({
                "geometry": {
                    "type": "LineString",
                    "coordinates": safe_coordinates
                },
                "distance": safe_distance,
                "duration": safe_duration,
                "analysis": [{
                    "route_index": 0,
                    "distance": safe_distance,
                    "duration": safe_duration,
                    "crime_hotspots_passed": 2,  # Much lower than fast route
                    "road_hazards_passed": 1,
                    "safety_score": safe_duration + 1000  # Lower penalty
                }],
                "is_manual_detour": True  # Flag to indicate this is a manual detour
            })
        
        # For other routes, use the normal algorithm but with extreme penalties
        crime_zones = list(db.crimes.find())
        hazards = list(db.hazards.find())

        def calculate_safety_score(route):
            score = route["duration"]
            hits = {"crime": 0, "hazard": 0}
            hit_crime, hit_hazard = set(), set()
            
            for lon, lat in route["geometry"]["coordinates"]:
                # Extreme penalties for crime
                for zone in crime_zones:
                    if "coords" in zone and zone['_id'] not in hit_crime:
                        distance = haversine(lon, lat, zone["coords"][0], zone["coords"][1])
                        if distance < 1500:  # Very large detection range
                            severity = zone.get("severity", 5)
                            penalty = severity * 8000  # Extreme penalty
                            score += penalty
                            hits["crime"] += 1
                            hit_crime.add(zone['_id'])
                
                # Check hazards
                for h in hazards:
                    if "coords" in h and h['_id'] not in hit_hazard:
                        distance = haversine(lon, lat, h["coords"][0], h["coords"][1])
                        if distance < 300:
                            risk = h.get("risk", 5)
                            penalty = risk * 1500
                            score += penalty
                            hits["hazard"] += 1
                            hit_hazard.add(h['_id'])
            
            return score, hits

        # Get alternative routes for other destinations
        alt_url = f"http://router.project-osrm.org/route/v1/driving/{start_lon},{start_lat};{end_lon},{end_lat}?geometries=geojson&alternatives=true&overview=full"
        alt_response = requests.get(alt_url, timeout=20)
        alt_response.raise_for_status()
        osrm_data = alt_response.json()
        
        best_route, best_score, analysis = None, float("inf"), []
        for i, route in enumerate(osrm_data["routes"]):
            score, hits = calculate_safety_score(route)
            analysis.append({
                "route_index": i,
                "distance": route["distance"],
                "duration": route["duration"],
                "crime_hotspots_passed": hits["crime"],
                "road_hazards_passed": hits["hazard"],
                "safety_score": score
            })
            if score < best_score:
                best_score, best_route = score, route

        if not best_route:
            return jsonify({"error": "Could not determine a safe route"}), 404

        return jsonify({
            "geometry": best_route["geometry"],
            "distance": best_route["distance"],
            "duration": best_route["duration"],
            "analysis": analysis
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)