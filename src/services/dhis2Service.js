import axios from 'axios';

/**
 * DHIS2 API Service
 * Standardized to prioritize @dhis2/app-runtime Engine
 */
class DHIS2Service {
    constructor() {
        this.api = axios.create({
            baseURL: '/api',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        this.engine = null;
    }

    setEngine(engine) {
        this.engine = engine;
        console.log('DHIS2 Service: Data Engine linked successfully.');
    }

    async getDataElement(id) {
        if (!this.engine) return null;
        try {
            const res = await this.engine.query({
                de: {
                    resource: 'dataElements',
                    id: id,
                    params: {
                        fields: ['id', 'displayName', 'valueType', 'optionSet[id,displayName,options[id,displayName,code]]']
                    }
                }
            });
            return res.de;
        } catch (e) {
            console.error(`Error fetching Data Element ${id}:`, e);
            return null;
        }
    }

    async getDataElements(ids) {
        if (!this.engine || !ids?.length) return [];
        try {
            const res = await this.engine.query({
                elements: {
                    resource: 'dataElements',
                    params: {
                        filter: `id:in:[${ids.join(',')}]`,
                        fields: ['id', 'displayName', 'valueType', 'optionSet[id,displayName,options[id,displayName,code]]'],
                        paging: 'false'
                    }
                }
            });
            return res.elements?.dataElements || [];
        } catch (e) {
            console.error(`Error fetching Data Elements ${ids}:`, e);
            return [];
        }
    }

    async postDataValues(dataValues) {
        if (this.engine) {
            return await this.engine.mutate({
                resource: 'dataValueSets',
                type: 'create',
                data: { dataValues }
            });
        }
        const response = await this.api.post('dataValueSets', { dataValues });
        return response.data;
    }

    async getSystemInfo() {
        if (this.engine) {
            try {
                const res = await this.engine.query({ info: { resource: 'system/info' } });
                this.version = res.info?.version;
                console.log(`DHIS2 Version detected: ${this.version}`);
                return res.info;
            } catch (e) {
                console.error('Error fetching system info:', e);
                return null;
            }
        }
        try {
            const resp = await this.api.get('system/info');
            this.version = resp.data?.version;
            return resp.data;
        } catch (e) { return null; }
    }

    /**
     * Detect whether we're running inside a DHIS2 context (system proxy available)
     * Sets `this.isDhis` boolean and returns it.
     */
    async detectProxy() {
        try {
            // Prefer engine if available
            if (this.engine) {
                const res = await this.engine.query({ info: { resource: 'system/info' } });
                this.isDhis = !!res.info;
                return this.isDhis;
            }

            const resp = await this.api.get('system/info');
            this.isDhis = !!resp.data;
            return this.isDhis;
        } catch (e) {
            this.isDhis = false;
            return false;
        }
    }

    async postEvents(events) {
        if (!this.version) await this.getSystemInfo();

        // DHIS2 Version parsing: 
        // 2.36 -> major 2, minor 36
        // 41.0 -> major 41, minor 0
        const parts = this.version?.split('.') || [];
        const vMajor = parseInt(parts[0]) || 0;
        const vMinor = parseInt(parts[1]) || 0;

        // New Tracker API (preferred for 2.36+, required for 41+)
        const useNewTracker = (vMajor === 2 && vMinor >= 36) || vMajor >= 40;

        if (this.engine) {
            console.log(`Pushing events via Engine (v${this.version}, useNewTracker=${useNewTracker})...`);
            try {
                return await this.engine.mutate({
                    resource: useNewTracker ? 'tracker' : 'events',
                    type: 'create',
                    data: { events },
                    params: {
                        async: false,
                        importStrategy: 'CREATE_AND_UPDATE',
                        atomicMode: 'OBJECT'
                    }
                });
            } catch (error) {
                console.error('DHIS2 Post Error:', error.details || error);
                throw error;
            }
        }

        console.warn('No engine found, attempting axios fallback...');
        const payload = { events };
        const queryParams = '?async=false&importStrategy=CREATE_AND_UPDATE';
        try {
            // Try tracker first if version suggests it
            const endpoint = useNewTracker ? `tracker${queryParams}` : `events${queryParams}`;
            const resp = await this.api.post(endpoint, payload);
            return resp.data;
        } catch (e) {
            // Ultimate fallback
            return (await this.api.post(`events${queryParams}`, payload)).data;
        }
    }

    async saveConfiguration(config) {
        if (this.engine) {
            try {
                return await this.engine.mutate({
                    resource: 'dataStore/odk-bridge/config',
                    type: 'update',
                    data: config
                });
            } catch (e) {
                if (e.details?.httpStatusCode === 404) {
                    return await this.engine.mutate({
                        resource: 'dataStore/odk-bridge/config',
                        type: 'create',
                        data: config
                    });
                }
                throw e;
            }
        }
        return (await this.api.post('dataStore/odk-bridge/config', config)).data;
    }

    async loadConfiguration() {
        if (this.engine) {
            try {
                const res = await this.engine.query({ config: { resource: 'dataStore/odk-bridge/config' } });
                return res.config;
            } catch (e) {
                if (e.details?.httpStatusCode === 404) return null;
                throw e;
            }
        }
        return (await this.api.get('dataStore/odk-bridge/config')).data;
    }

    async saveSyncLog(log, instanceId = 'default') {
        const timestamp = new Date().toISOString().replace(/:/g, '-');
        const logKey = `sync-log-${instanceId}-${timestamp}`;
        if (this.engine) {
            try {
                return await this.engine.mutate({
                    resource: `dataStore/odk-bridge/${logKey}`,
                    type: 'create',
                    data: log
                });
            } catch (e) { return null; }
        }
        try {
            return (await this.api.post(`dataStore/odk-bridge/${logKey}`, log)).data;
        } catch (e) { return null; }
    }

    async getSyncLogs(instanceId = 'default') {
        if (this.engine) {
            try {
                const res = await this.engine.query({ keys: { resource: 'dataStore/odk-bridge' } });
                const prefix = `sync-log-${instanceId}-`;
                const logs = await Promise.all(res.keys.filter(k => k.startsWith(prefix)).map(async k => {
                    const detail = await this.engine.query({ log: { resource: `dataStore/odk-bridge/${k}` } });
                    return { key: k, ...detail.log };
                }));
                return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            } catch (e) { return []; }
        }
        return [];
    }

    async loadSyncState(instanceId = 'default') {
        const key = `sync-state-${instanceId}`;
        try {
            if (this.engine) {
                const res = await this.engine.query({ state: { resource: `dataStore/odk-bridge/${key}` } });
                return res.state || {};
            }
            const res = await this.api.get(`dataStore/odk-bridge/${key}`);
            return res.data || {};
        } catch (e) {
            return {};
        }
    }

    async saveSyncState(instanceId = 'default', state) {
        const key = `sync-state-${instanceId}`;
        const stateString = JSON.stringify(state);
        const stateSizeKB = Math.round(stateString.length / 1024);

        console.log(`[DHIS2] Saving sync state (${stateSizeKB} KB)...`);

        // DHIS2 DataStore typical limit is 50KB-100KB per key (depending on version/config)
        if (stateSizeKB > 50) {
            console.warn(`[DHIS2] Sync state is getting large (${stateSizeKB} KB). Consider implementing chunking.`);
        }

        try {
            if (this.engine) {
                try {
                    return await this.engine.mutate({
                        resource: `dataStore/odk-bridge/${key}`,
                        type: 'update',
                        data: state
                    });
                } catch (e) {
                    if (e.details?.httpStatusCode === 404) {
                        return await this.engine.mutate({
                            resource: `dataStore/odk-bridge/${key}`,
                            type: 'create',
                            data: state
                        });
                    }
                    throw e;
                }
            }
            try {
                return (await this.api.put(`dataStore/odk-bridge/${key}`, state)).data;
            } catch (e) {
                return (await this.api.post(`dataStore/odk-bridge/${key}`, state)).data;
            }
        } catch (e) {
            console.error('[DHIS2] Error saving sync state:', e);
            throw new Error(`Failed to persist sync state. This might cause future duplicates. Size: ${stateSizeKB}KB. Error: ${e.message}`);
        }
    }

    /**
     * Search for an existing event in DHIS2 by an ODK ID stored in a Data Element.
     * Implements DHIS2 best practice: GET request to find existing events before CREATE_AND_UPDATE
     * Reference: https://docs.dhis2.org/en/develop/using-the-api/dhis-core-version-master/tracker.html
     * 
     * @param {string} programId - DHIS2 Program UID
     * @param {string} orgUnitId - DHIS2 Organization Unit UID
     * @param {string} dataElementId - DHIS2 Data Element UID containing the ODK ID
     * @param {string} odkId - The unique ODK submission identifier to search for
     * @returns {Promise<string|null>} - DHIS2 Event UID if found, null otherwise
     */
    async findEventByOdkId(programId, orgUnitId, dataElementId, odkId) {
        if (!this.engine || !dataElementId || !odkId) {
            console.warn('[DHIS2] Cannot search for existing event: missing required parameters');
            return null;
        }

        console.log(`[DHIS2] Searching for existing event with ${dataElementId}=${odkId}`);

        try {
            // Modern Tracker API (DHIS2 2.36+)
            // Uses filter syntax: dataElementUID:eq:value
            const res = await this.engine.query({
                events: {
                    resource: 'tracker/events',
                    params: {
                        program: programId,
                        orgUnit: orgUnitId,
                        ouMode: 'SELECTED',
                        filter: `${dataElementId}:eq:${odkId}`,
                        pageSize: 1,
                        fields: 'event,occurredAt,status'
                    }
                }
            });

            const eventUid = res.events?.instances?.[0]?.event;
            if (eventUid) {
                console.log(`[DHIS2] ✓ Found existing event: ${eventUid}`);
                return eventUid;
            }

            console.log('[DHIS2] No existing event found (will create new)');
            return null;

        } catch (e) {
            // Fallback to Legacy Events API (DHIS2 < 2.36)
            console.warn('[DHIS2] Tracker API unavailable, trying legacy Events API...', e.message);

            try {
                const res = await this.engine.query({
                    events: {
                        resource: 'events',
                        params: {
                            program: programId,
                            orgUnit: orgUnitId,
                            ouMode: 'SELECTED',
                            filter: `${dataElementId}:eq:${odkId}`,
                            pageSize: 1
                        }
                    }
                });

                const eventUid = res.events?.events?.[0]?.event;
                if (eventUid) {
                    console.log(`[DHIS2] ✓ Found existing event (legacy API): ${eventUid}`);
                    return eventUid;
                }

                return null;
            } catch (e2) {
                console.error('[DHIS2] Failed to search for existing events:', e2.message);
                return null;
            }
        }
    }
}

export default new DHIS2Service();
