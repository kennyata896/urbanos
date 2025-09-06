import React, { useRef, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import axios from 'axios';

const MapLegend = ({ routeType }) => (
  <div className="map-legend">
    <div className="legend-header">
      <h4>Heatmap Legend</h4>
    </div>
    <div className="legend-items">
      <div className="legend-item"><span className="legend-color legend-color-pothole"></span><span className="legend-label">Road Hazards</span></div>
      {routeType === 'fast' && (<div className="legend-item"><span className="legend-color legend-color-traffic"></span><span className="legend-label">Traffic Congestion</span></div>)}
      {routeType === 'safe' && (<div className="legend-item"><span className="legend-color legend-color-crime"></span><span className="legend-label">Crime Hotspots</span></div>)}
    </div>
  </div>
);

const RouteAnalysis = ({ analysis, routeType }) => {
  if (routeType !== 'safe' || !analysis || analysis.length === 0) {
    return null;
  }
  const sortedAnalysis = [...analysis].sort((a, b) => a.safety_score - b.safety_score);
  return (
    <div className="sidebar-section">
      <div className="section-header">
        <h3>Route Analysis</h3>
      </div>
      <p className="analysis-intro">
        Found {sortedAnalysis.length} alternate routes. The highlighted path was chosen as the optimal balance of speed and safety.
      </p>
      <div className="analysis-table">
        {sortedAnalysis.map((route, index) => (
          <div key={index} className={`analysis-row ${index === 0 ? 'chosen' : ''}`}>
            <div className="analysis-route-name">Route {index + 1} {index === 0 && "(Selected)"}</div>
            <div className="analysis-stat">
              <span className="stat-label">Crime Hotspots Passed:</span>
              <span className="stat-value">{route.crime_hotspots_passed}</span>
            </div>
             <div className="analysis-stat">
              <span className="stat-label">Road Hazards Passed:</span>
              <span className="stat-value">{route.road_hazards_passed}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const MapPage = () => {
  const MAPTILER_API_KEY = "tFXDpeXdbYs4ePxhWUit";
  const mapContainer = useRef(null);
  const map = useRef(null);
  const markersRef = useRef([]);
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [isReportModeActive, setIsReportModeActive] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newHazardCoords, setNewHazardCoords] = useState(null);
  const [reportType, setReportType] = useState('Pothole');
  const [reportDescription, setReportDescription] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [areHeatmapsVisible, setAreHeatmapsVisible] = useState(true);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);

  const reportModeRef = useRef(isReportModeActive);

  useEffect(() => {
    reportModeRef.current = isReportModeActive;
  }, [isReportModeActive]);

  const loadRouteData = async () => {
    if (!map.current?.getSource('route-source')) return;
    setIsLoading(true);
    setError(null);
    setAnalysisData(null);

    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    
    try {
      const startId = searchParams.get('start');
      const endId = searchParams.get('end');
      const type = searchParams.get('type');

      const locationsRes = await axios.get('http://127.0.0.1:5000/api/locations');
      const startLocation = locationsRes.data.find(loc => loc.id === startId);
      const endLocation = locationsRes.data.find(loc => loc.id === endId);

      if (!startLocation || !endLocation) throw new Error('Invalid start or end location.');

      const params = { start_lon: startLocation.coords[0], start_lat: startLocation.coords[1], end_lon: endLocation.coords[0], end_lat: endLocation.coords[1] };
      const routeUrl = `http://127.0.0.1:5000/api/${type}-route`;

      const [routeRes, potholeRes, trafficRes, crimeRes] = await Promise.all([
        axios.get(routeUrl, { params }),
        axios.get('http://127.0.0.1:5000/api/hazard-heatmap'),
        axios.get('http://127.0.0.1:5000/api/traffic-heatmap'),
        axios.get('http://127.0.0.1:5000/api/crime-heatmap'),
      ]);

      const routeData = routeRes.data;
      if (!routeData?.geometry) throw new Error('No route geometry found.');

      map.current.getSource('pothole-source').setData(potholeRes.data);
      map.current.getSource('traffic-source').setData(trafficRes.data);
      map.current.getSource('crime-source').setData(crimeRes.data);
      map.current.getSource('route-source').setData(routeData.geometry);
      
      if (routeData.analysis) {
        setAnalysisData(routeData.analysis.sort((a, b) => a.safety_score - b.safety_score));
      }

      const routeColor = type === 'safe' ? '#28a745' : '#007bff';
      map.current.setPaintProperty('route-layer', 'line-color', routeColor);

      const distanceKm = (routeData.distance / 1000).toFixed(2);
      const durationMin = Math.round(routeData.duration / 60);
      setRouteInfo({ distance: distanceKm, duration: durationMin, type });

      const addMarker = (coords, className, popupHtml) => {
        const el = document.createElement('div');
        el.className = className;
        const popup = new maplibregl.Popup({ offset: 15 }).setHTML(popupHtml);
        const marker = new maplibregl.Marker({ element: el }).setLngLat(coords).setPopup(popup).addTo(map.current);
        markersRef.current.push(marker);
      };

      addMarker(startLocation.coords, 'marker-start', `<div class="popup-title">${startLocation.name}</div>`);
      addMarker(endLocation.coords, 'marker-end', `<div class="popup-title">${endLocation.name}</div>`);

      const bounds = routeData.geometry.coordinates.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(routeData.geometry.coordinates[0], routeData.geometry.coordinates[0]));
      map.current.fitBounds(bounds, { padding: {top: 50, bottom: 50, left: 370, right: 50} });

    } catch (err) {
      console.error(err);
      setError('Could not load route data. Check if backend is running.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (map.current) return;
    const styleUrl = `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_API_KEY}`;
    map.current = new maplibregl.Map({ container: mapContainer.current, style: styleUrl, center: [79.95, 23.16], zoom: 12 });

    map.current.on('load', () => {
      ['route', 'pothole', 'traffic', 'crime'].forEach(src => map.current.addSource(`${src}-source`, { type: 'geojson', data: null }));
      map.current.addLayer({ id: 'pothole-heatmap', type: 'heatmap', source: 'pothole-source', paint: { 'heatmap-intensity': 1.2, 'heatmap-radius': 30, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(245,245,245,0)', 1, 'rgba(33,33,33,0.9)'] } });
      map.current.addLayer({ id: 'traffic-heatmap', type: 'heatmap', source: 'traffic-source', paint: { 'heatmap-intensity': 1.5, 'heatmap-radius': 35, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,235,59,0)', 1, 'rgb(244,67,54)'] } });
      map.current.addLayer({ id: 'crime-heatmap', type: 'heatmap', source: 'crime-source', paint: { 'heatmap-intensity': 1.3, 'heatmap-radius': 40, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(33,150,243,0)', 1, 'rgba(103,58,183,0.9)'] } });
      map.current.addLayer({ id: 'route-layer', type: 'line', source: 'route-source', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#007bff', 'line-width': 6 } });
      map.current.on('click', (e) => {
        if (reportModeRef.current) {
          setNewHazardCoords([e.lngLat.lng, e.lngLat.lat]);
          setIsModalOpen(true);
          setIsReportModeActive(false);
        }
      });
      loadRouteData();
    });
    return () => { map.current?.remove(); map.current = null; };
  }, []);

  const toggleHeatmaps = () => {
    const newVisibility = !areHeatmapsVisible;
    setAreHeatmapsVisible(newVisibility);
    const type = searchParams.get('type');
    if (map.current) {
      map.current.setLayoutProperty('pothole-heatmap', 'visibility', newVisibility ? 'visible' : 'none');
      map.current.setLayoutProperty('traffic-heatmap', 'visibility', (newVisibility && type === 'fast') ? 'visible' : 'none');
      map.current.setLayoutProperty('crime-heatmap', 'visibility', (newVisibility && type === 'safe') ? 'visible' : 'none');
    }
  };

  const handleEnterReportMode = () => { setIsReportModeActive(true); setReportStatus(''); };
  const handleCancelReport = () => { setIsModalOpen(false); setIsReportModeActive(false); setReportStatus(''); };
  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!newHazardCoords) return;
    const reportData = { coords: newHazardCoords, type: reportType, description: reportDescription };
    try {
      await axios.post('http://127.0.0.1:5000/api/report-hazard', reportData);
      setReportStatus('Report submitted successfully!');
      if (map.current) {
        const el = document.createElement('div');
        el.className = 'pulse-marker';
        const pulseMarker = new maplibregl.Marker({ element: el }).setLngLat(newHazardCoords).addTo(map.current);
        setTimeout(() => pulseMarker.remove(), 2500);
      }
      setTimeout(() => { setIsModalOpen(false); setReportDescription(''); }, 2000);
    } catch (err) {
      setReportStatus('Failed to submit report. Please try again.');
      console.error(err);
    }
  };

  return (
    <div className="map-page-container">
      {isModalOpen && (
        <div className="report-modal-backdrop">
          <div className="report-modal-content">
            <button className="modal-close-btn" onClick={handleCancelReport}>×</button>
            <h3>Report a Hazard</h3>
            <p className="modal-subtitle">Location selected. Please provide details.</p>
            <form onSubmit={handleReportSubmit}>
              <div className="form-group"><label>Hazard Type</label><select value={reportType} onChange={(e) => setReportType(e.target.value)}><option>Pothole</option><option>Damaged Road</option><option>Water Logging</option><option>Street Light Out</option><option>Other</option></select></div>
              <div className="form-group"><label>Description (Optional)</label><textarea rows="3" value={reportDescription} onChange={(e) => setReportDescription(e.target.value)} placeholder="Provide additional details..." /></div>
              <div className="report-modal-actions"><button type="button" className="btn-cancel" onClick={handleCancelReport}>Cancel</button><button type="submit" className="btn-submit">Submit Report</button></div>
              {reportStatus && (<p className={`report-status ${reportStatus.includes('success') ? 'success' : 'error'}`}>{reportStatus}</p>)}
            </form>
          </div>
        </div>
      )}
      <div className="map-header">
        <div className="header-content">
          <Link to="/" className="back-button"><span className="back-arrow">←</span> Plan New Route</Link>
          <h1 className="page-title">{searchParams.get('type') === 'safe' ? 'Safe Route' : 'Fastest Route'}</h1>
        </div>
      </div>
      <div className="map-content">
        <div className="map-sidebar">
          <div className="sidebar-section">
            <div className="section-header" onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}>
              <h3>Route Information</h3>
              <span className="toggle-icon">{isSidebarExpanded ? '−' : '+'}</span>
            </div>
            {isSidebarExpanded && (
              <>
                {routeInfo && (
                  <div className="route-details">
                    <div className="route-stat"><span className="stat-label">Distance</span><span className="stat-value">{routeInfo.distance} km</span></div>
                    <div className="route-stat"><span className="stat-label">Estimated Time</span><span className="stat-value">{routeInfo.duration} min</span></div>
                    <div className="route-stat"><span className="stat-label">Route Type</span><span className="stat-value">{routeInfo.type === 'safe' ? 'Safest' : 'Fastest'}</span></div>
                  </div>
                )}
                <div className="action-buttons">
                  <button onClick={toggleHeatmaps} className={`toggle-heatmaps-btn ${areHeatmapsVisible ? 'active' : ''}`}>{areHeatmapsVisible ? 'Hide Heatmaps' : 'Show Heatmaps'}</button>
                  <button onClick={handleEnterReportMode} className={`btn-report ${isReportModeActive ? 'active' : ''}`} disabled={isReportModeActive}>{isReportModeActive ? 'Select Location...' : 'Report Hazard'}</button>
                </div>
                {isReportModeActive && (<div className="report-instruction"><div className="instruction-icon">📍</div><p>Click on the map to place your report</p></div>)}
              </>
            )}
          </div>
          <RouteAnalysis analysis={analysisData} routeType={searchParams.get('type')} />
          <MapLegend routeType={searchParams.get('type')} />
        </div>
        <div className="map-container-wrapper">
          <div ref={mapContainer} className={`map-container ${isReportModeActive ? 'reporting-active' : ''}`} />
          {isLoading && (<div className="loading-overlay"><div className="loading-spinner"></div><p>Loading route data...</p></div>)}
          {error && (<div className="error-banner"><span className="error-icon">⚠️</span><span>{error}</span><button onClick={loadRouteData} className="retry-btn">Retry</button></div>)}
        </div>
      </div>
    </div>
  );
};

export default MapPage;