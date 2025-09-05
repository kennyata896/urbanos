import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const HomePage = () => {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [routeType, setRouteType] = useState('fast');
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get('http://127.0.0.1:5000/api/locations')
      .then(response => {
        setLocations(response.data);
        if (response.data.length >= 2) {
          setStart(response.data[0].id);
          setEnd(response.data[1].id);
        }
      })
      .catch(err => {
        console.error("Failed to fetch locations:", err);
        setError("Could not connect to backend. Is it running?");
      });
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    navigate(`/map?start=${start}&end=${end}&type=${routeType}`);
  };

  return (
    <div className="homepage-container">
      <div className="form-card">
        <h1>Urbanos</h1>
        <p>Intelligence for your city life.</p>
        {error ? <p style={{color: '#dc3545'}}>{error}</p> : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="start-location">Start</label>
              <select id="start-location" value={start} onChange={(e) => setStart(e.target.value)} disabled={!locations.length}>
                {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="end-location">End</label>
              <select id="end-location" value={end} onChange={(e) => setEnd(e.target.value)} disabled={!locations.length}>
                {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Route Type</label>
              <div className="route-type-selector">
                <button type="button" className={routeType === 'fast' ? 'active' : ''} onClick={() => setRouteType('fast')}>Fastest</button>
                <button type="button" className={routeType === 'safe' ? 'active' : ''} onClick={() => setRouteType('safe')}>Safest</button>
              </div>
            </div>
            <button type="submit" className="submit-btn" disabled={!locations.length}>Plan My Route</button>
          </form>
        )}
      </div>
    </div>
  );
};

export default HomePage;