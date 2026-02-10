/**
 * Compass App Logic
 * Handles device orientation events to rotate the compass dial.
 * Handles geolocation to display current coordinates.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Wrap initialization in try-catch to alert errors
    try {
        const compassDial = document.getElementById('compass-dial');
        const headingDisplay = document.getElementById('heading-display');
        const latDisplay = document.getElementById('latitude');
        const longDisplay = document.getElementById('longitude');
        const altDisplay = document.getElementById('altitude'); // New Altitude Display
        const dialFace = document.querySelector('.dial-face');

        if (!compassDial || !headingDisplay || !latDisplay || !longDisplay || !dialFace) {
            console.error("Critical elements missing");
        }

        // 1. Generate Compass Dial UI
        for (let i = 0; i < 360; i += 2) {
            const tickContainer = document.createElement('div');
            tickContainer.className = 'dial-marker';
            tickContainer.style.transform = `translateX(-50%) rotate(${i}deg)`;
            const tick = document.createElement('div');
            tick.className = 'dial-tick';
            if (i % 10 === 0) tick.classList.add('major');
            tickContainer.appendChild(tick);
            if (i % 20 === 0) {
                const label = document.createElement('div');
                label.className = 'dial-label';
                let text = i.toString();
                if (i === 0) { text = 'N'; label.classList.add('north'); }
                else if (i === 90) text = 'E';
                else if (i === 180) text = 'S';
                else if (i === 270) text = 'W';
                label.innerText = text;
                tickContainer.appendChild(label);
            }
            dialFace.appendChild(tickContainer);
        }

        // 2. Handle Orientation
        let lastHeading = 0;

        // Load saved calibration if available
        let savedOffset = localStorage.getItem('compassCalibration');
        let calibrationOffset = savedOffset ? parseFloat(savedOffset) : 0;

        let lastRawHeading = 0;
        let lastDisplayedHeading = 0;
        let eventCount = 0;
        let nullDataCount = 0;

        // Tuning for stability
        const smoothingFactor = 0.02; // Very slow/smooth for maximum stability

        // Debug Elements
        const debugConsole = document.getElementById('debug-console');
        const dAlpha = document.getElementById('debug-alpha');
        const dHeading = document.getElementById('debug-heading');
        const dAbs = document.getElementById('debug-abs');
        const dMode = document.getElementById('debug-mode');
        const dCount = document.getElementById('debug-count');
        const dSecure = document.getElementById('debug-secure');

        if (dSecure) dSecure.innerText = window.isSecureContext ? "Yes" : "No";

        if (headingDisplay) {
            headingDisplay.addEventListener('click', () => {
                if (debugConsole) debugConsole.style.display = debugConsole.style.display === 'none' ? 'block' : 'none';
                requestPermission();
            });
        }

        const calibrateBtn = document.getElementById('calibrate-btn');
        if (calibrateBtn) {
            calibrateBtn.addEventListener('click', () => {
                calibrationOffset = lastRawHeading;
                localStorage.setItem('compassCalibration', calibrationOffset);
                lastHeading = 0;
                alert("Calibrated! Saved as North.");
            });
        }

        const smoothHeading = (current, target) => {
            let diff = target - current;
            while (diff > 180) diff -= 360;
            while (diff < -180) diff += 360;
            return current + diff * smoothingFactor;
        };

        const handleOrientation = (event, mode = 'standard') => {
            eventCount++;
            if (dCount && debugConsole && debugConsole.style.display !== 'none') {
                dCount.innerText = eventCount;
            }

            let heading = null;
            let rawAlpha = event.alpha;

            // Check for blocked sensors
            if (rawAlpha === null) {
                nullDataCount++;
                if (nullDataCount > 50 && !window.isSecureContext) {
                    if (!document.getElementById('sensor-warning')) {
                        const warn = document.createElement('div');
                        warn.id = 'sensor-warning';
                        warn.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:rgba(0,0,0,0.8); color:white; padding:20px; text-align:center; z-index:1000; border-radius:8px;';
                        warn.innerHTML = '<strong>Sensors Blocked</strong><br>Chrome requires HTTPS for compass data.<br><br>Enable "Insecure origins treated as secure" in chrome://flags or install as PWA.';
                        document.body.appendChild(warn);
                        setTimeout(() => warn.remove(), 8000);
                    }
                }
            } else {
                nullDataCount = 0;
            }

            if (debugConsole && debugConsole.style.display !== 'none') {
                dAlpha.innerText = rawAlpha !== null ? rawAlpha.toFixed(2) : 'null';
                dAbs.innerText = event.absolute ? 'Yes' : 'No';
                dMode.innerText = mode;
            }

            if (event.webkitCompassHeading) {
                heading = event.webkitCompassHeading;
                if (dMode) dMode.innerText = 'iOS WebKit';
            } else if (event.alpha !== null) {
                heading = 360 - event.alpha;
            }

            if (heading === null) return;

            heading = (heading + 360) % 360;
            lastRawHeading = heading;

            let calibratedHeading = heading - calibrationOffset;
            calibratedHeading = (calibratedHeading + 360) % 360;

            if (dHeading && debugConsole && debugConsole.style.display !== 'none') {
                dHeading.innerText = calibratedHeading.toFixed(2);
            }

            if (Math.abs(lastHeading - calibratedHeading) > 360) lastHeading = calibratedHeading;
            const smoothed = smoothHeading(lastHeading, calibratedHeading);
            lastHeading = smoothed;
            const rotation = -smoothed;

            requestAnimationFrame(() => {
                if (compassDial) compassDial.style.transform = `rotate(${rotation}deg)`;

                // Normalize for display (0-360)
                const displayHeading = ((smoothed % 360) + 360) % 360;

                // Only update text if changed significantly (> 0.5 degrees) or first run
                // This prevents the number from dancing wildly
                if (Math.abs(displayHeading - lastDisplayedHeading) > 0.5 || Math.abs(displayHeading - lastDisplayedHeading) > 359) {
                    if (headingDisplay) headingDisplay.innerText = `N ${Math.round(displayHeading)}°`;
                    lastDisplayedHeading = displayHeading;
                }
            });
        };

        const requestPermission = async () => {
            if (typeof DeviceOrientationEvent !== 'undefined' &&
                typeof DeviceOrientationEvent.requestPermission === 'function') {
                try {
                    const permission = await DeviceOrientationEvent.requestPermission();
                    if (permission === 'granted') {
                        window.addEventListener('deviceorientation', handleOrientation);
                    } else {
                        alert('Permission denied.');
                    }
                } catch (error) {
                    alert('Error: ' + error.message);
                }
            }
        };

        // Listeners for Android
        if ('ondeviceorientationabsolute' in window) {
            window.addEventListener('deviceorientationabsolute', (e) => {
                const eventData = {
                    alpha: e.alpha,
                    beta: e.beta,
                    gamma: e.gamma,
                    absolute: true,
                    webkitCompassHeading: e.webkitCompassHeading
                };
                handleOrientation(eventData, 'Abs Event');
            });
        }

        window.addEventListener('deviceorientation', (e) => handleOrientation(e, 'Std Event'));

        document.body.addEventListener('click', () => requestPermission(), { once: true });

        // Geolocation with Altitude and Heading
        if ("geolocation" in navigator) {
            // Using watchPosition instead of getCurrentPosition for updates
            const geoOptions = {
                enableHighAccuracy: true,
                maximumAge: 1000,
                timeout: 5000
            };

            navigator.geolocation.watchPosition((position) => {
                const lat = position.coords.latitude;
                const long = position.coords.longitude;
                const alt = position.coords.altitude;
                const speed = position.coords.speed; // Speed in m/s
                const navHeading = position.coords.heading; // Bearing in degrees

                const latDir = lat >= 0 ? 'N' : 'S';
                const longDir = long >= 0 ? 'E' : 'W';

                if (latDisplay) latDisplay.innerText = `${latDir} ${Math.abs(lat).toFixed(4)}°`;
                if (longDisplay) longDisplay.innerText = `${longDir} ${Math.abs(long).toFixed(4)}°`;
                if (altDisplay) altDisplay.innerText = alt !== null ? `Alt: ${Math.round(alt)}m` : "Alt: --";

                // Auto-calibrate Compass using GPS Bearing if moving
                if (speed && speed > 1.0 && navHeading !== null && !isNaN(navHeading)) {
                    // We are moving significantly (>3.6km/h)
                    // The GPS heading is accurate True North
                    // We can use this to update our offset

                    // Our current "Raw Compass Heading" (without offset) is: lastRawHeading
                    // We want (lastRawHeading - newOffset) = navHeading
                    // So: newOffset = lastRawHeading - navHeading

                    let newOffset = lastRawHeading - navHeading;
                    newOffset = (newOffset + 360) % 360;

                    // Smooth the offset transition slightly to avoid jump? 
                    // Or just snap it because GPS is authority. Let's snap it for now.
                    if (Math.abs(calibrationOffset - newOffset) > 2) {
                        calibrationOffset = newOffset;
                        if (dMode) dMode.innerText = "GPS Calibrated";

                        // Optional: Save this new offset?
                        // localStorage.setItem('compassCalibration', calibrationOffset);
                    }
                }

            }, (error) => {
                if (latDisplay) latDisplay.innerText = "GPS Off";
            }, geoOptions);
        }

        // Try Generic Sensor API (Magnetometer) for Absolute Orientation
        if ('Magnetometer' in window) {
            try {
                const sensor = new Magnetometer({ frequency: 10 });
                sensor.addEventListener('reading', (e) => {
                    const { x, y } = sensor;
                    let heading = Math.atan2(y, x) * (180 / Math.PI);
                    heading = 90 - heading;
                    heading = (heading + 360) % 360;

                    const simEvent = {
                        alpha: 360 - heading,
                        absolute: true,
                        webkitCompassHeading: null
                    };
                    handleOrientation(simEvent, 'Magnetometer API');
                });
                sensor.addEventListener('error', (event) => { });
                sensor.start();
            } catch (error) { }
        }

    } catch (err) {
        alert("App Error: " + err.message);
    }
});
