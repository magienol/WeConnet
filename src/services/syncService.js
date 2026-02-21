import odkService from './odkService';
import dhis2Service from './dhis2Service';

/**
 * Synchronization Service
 * Handles the synchronization of data from ODK to DHIS2
 */

class SyncService {
    /**
     * Normalize string for comparison
     */
    normalizeString(str) {
        if (!str) return '';
        return str.toString()
            .toLowerCase()
            .trim()
            .replace(/[_-]/g, ' ')
            .replace(/\s+/g, ' ');
    }

    /**
     * Generate a simple hash for a string
     */
    _hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return hash.toString();
    }

    /**
     * Identify a truly unique and stable ID for a submission.
     * PRIORITY: submission_uuid (as requested by user)
     */
    getSubmissionId(submission) {
        // Priority 1: submission_uuid (explicit user requirement)
        if (submission.submission_uuid) {
            return submission.submission_uuid;
        }

        // Priority 2: Other standard UUID fields
        const id = submission.__id ||
            submission.instanceId ||
            submission.instanceID ||
            submission.__system?.instanceId ||
            submission.meta?.instanceID ||
            submission.meta?.instanceId ||
            submission._uuid ||
            submission._id ||
            submission.id;

        if (id) return id;

        // Fallback: Generate stable hash from core content
        console.warn('[Sync] WARNING: No standard UUID found in submission. Using fallback hash.');
        const coreContent = JSON.stringify(submission).substring(0, 500);
        return `gen-${this._hashString(coreContent)}`;
    }

    /**
     * Generate a hash for the submission based on ONLY mapped fields
     */
    generateSubmissionHash(submission, mappings) {
        const valuesToHash = [];
        mappings.forEach(mapping => {
            const val = submission[mapping.odkField];
            if (val !== undefined && val !== null && val !== '') {
                valuesToHash.push(`${mapping.odkField}:${val}`);
            }
        });

        // Ensure date is consistent (ISO)
        const dateField = submission._submission_time ||
            submission.submissionDate ||
            submission.date ||
            submission.__system?.submissionDate ||
            submission.today;

        if (dateField) {
            const iso = new Date(dateField).toISOString().split('T')[0];
            valuesToHash.push(`date:${iso}`);
        }

        const str = valuesToHash.sort().join('|');
        return this._hashString(str);
    }

    /**
     * Identify which Data Element is used to store the ODK Unique ID (heuristic)
     */
    _findUniqueIdMapping(mappings) {
        const candidates = ['id', 'uuid', 'instance', 'guid', 'odk', 'serial'];
        return mappings.find(m =>
            candidates.some(c => m.odkField?.toLowerCase().includes(c))
        );
    }

    /**
     * Get period from submission
     */
    getPeriod(submission) {
        const dateField = submission.submissionDate ||
            submission.date ||
            submission.__system?.submissionDate ||
            submission.today ||
            new Date();
        const date = new Date(dateField);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        return `${year}${month}`;
    }

    transformSubmission(submission, mappings, orgUnitMapping, facilityCodeField) {
        const dataValues = [];
        const facilityCode = submission[facilityCodeField];
        const normalizedFacilityCode = this.normalizeString(facilityCode);

        const orgUnitMap = orgUnitMapping.mappings.find(
            m => this.normalizeString(m.odkValue) === normalizedFacilityCode
        );

        if (!orgUnitMap) {
            throw new Error(`Mapping failed: OrgUnit "${facilityCode}" not found.`);
        }

        mappings.forEach(mapping => {
            let odkValue = submission[mapping.odkField];
            if (odkValue !== undefined && odkValue !== null && odkValue !== '') {
                if (mapping.optionMappings) {
                    const normalizedOdkValue = odkValue.toString().trim().toLowerCase();
                    const mappedCode = Object.keys(mapping.optionMappings).find(code => {
                        const val = mapping.optionMappings[code];
                        return val?.toString().trim().toLowerCase() === normalizedOdkValue;
                    });
                    if (mappedCode) odkValue = mappedCode;
                }

                dataValues.push({
                    dataElement: mapping.dhis2Element,
                    orgUnit: orgUnitMap.dhis2OrgUnit,
                    period: this.getPeriod(submission),
                    value: odkValue
                });
            }
        });

        return dataValues;
    }

    transformToEvent(submission, mappings, orgUnitMapping, facilityCodeField, program, existingEventId = null) {
        const programId = typeof program === 'object' ? program.id : program;
        const programStageId = program?.programStages?.[0]?.id;

        const facilityCode = submission[facilityCodeField];
        const normalizedFacilityCode = this.normalizeString(facilityCode);
        const orgUnitMap = orgUnitMapping.mappings.find(
            m => this.normalizeString(m.odkValue) === normalizedFacilityCode
        );

        if (!orgUnitMap) {
            throw new Error(`Mapping failed: OrgUnit "${facilityCode}" not found.`);
        }

        const eventDataValues = [];
        mappings.forEach(mapping => {
            let odkValue = submission[mapping.odkField];
            if (odkValue !== undefined && odkValue !== null && odkValue !== '') {
                if (mapping.optionMappings) {
                    const normalizedOdkValue = odkValue.toString().trim().toLowerCase();
                    const mappedCode = Object.keys(mapping.optionMappings).find(code => {
                        const val = mapping.optionMappings[code];
                        return val?.toString().trim().toLowerCase() === normalizedOdkValue;
                    });
                    if (mappedCode) odkValue = mappedCode;
                }

                eventDataValues.push({
                    dataElement: mapping.dhis2Element,
                    value: odkValue
                });
            }
        });

        const dateField = submission._submission_time ||
            submission.submissionDate ||
            submission.date ||
            submission.__system?.submissionDate ||
            submission.today ||
            new Date();
        const eventDate = new Date(dateField).toISOString();

        const event = {
            program: programId,
            programStage: programStageId,
            orgUnit: orgUnitMap.dhis2OrgUnit,
            status: 'COMPLETED',
            occurredAt: eventDate,
            eventDate: eventDate,
            completedAt: eventDate,
            dataValues: eventDataValues
        };

        if (existingEventId) {
            event.event = existingEventId;
            event.uid = existingEventId;
        }

        return event;
    }

    _extractEventUids(result) {
        if (!result) return [];
        const reports = result.bundleReport?.typeReports?.find(r => r.trackerType === 'EVENT')?.objectReports ||
            result.typeReports?.find(r => r.trackerType === 'EVENT')?.objectReports || [];
        if (reports.length > 0) return reports;

        const summaries = result.response?.importSummaries || result.importSummaries || [];
        if (summaries.length > 0) {
            return summaries.map((s, i) => ({
                uid: s.reference || s.uid,
                index: s.index !== undefined ? s.index : i
            }));
        }

        const singleUid = result.response?.uid || result.uid;
        if (singleUid) return [{ uid: singleUid, index: 0 }];

        return [];
    }

    /**
     * Main Sync logic
     */
    async syncData(configuration) {
        const syncLog = {
            timestamp: new Date().toISOString(),
            status: 'started',
            submissionsProcessed: 0,
            submissionsSucceeded: 0,
            submissionsFailed: 0,
            errors: []
        };

        try {
            console.log('--- SYNC START (Idempotent Mode) ---');
            this._loggedFirstSubmissionKeys = false;

            const isProgram = !!configuration.dataSetForm?.selectedProgram;
            odkService.setCredentials(
                configuration.credentials.odkUrl,
                configuration.credentials.odkUsername,
                configuration.credentials.odkPassword,
                configuration.credentials.serverType || 'kobo'
            );

            const submissions = await odkService.getSubmissions(1, configuration.dataSetForm.selectedForm.id);
            syncLog.submissionsProcessed = submissions.length;

            const toPost = [];
            const syncState = await dhis2Service.loadSyncState(configuration.id);
            const newSyncState = { ...syncState };
            let skippedCount = 0;
            const submissionsInBatch = [];

            // Heuristic for ID lookup
            const idMapping = this._findUniqueIdMapping(configuration.deMapping.mappings);
            if (idMapping) console.log(`[Sync] ID Heuristic: Found potential Unique ID field "${idMapping.odkField}" mapped to ${idMapping.dhis2Element}`);

            for (const submission of submissions) {
                const submissionId = this.getSubmissionId(submission);
                const currentHash = this.generateSubmissionHash(submission, configuration.deMapping.mappings);

                const prevState = syncState[submissionId] || {};
                const prevHash = prevState.hash;
                let dhis2Id = prevState.dhis2Id;

                // Absolute Deduplication: If hash matches exactly, skip immediately
                if (prevHash === currentHash) {
                    skippedCount++;
                    continue;
                }

                // Metadata Fallback Lookup: If no UID in state, try searching DHIS2
                if (isProgram && !dhis2Id && idMapping) {
                    const odkIdVal = submission[idMapping.odkField];
                    if (odkIdVal) {
                        const facilityCode = submission[configuration.orgUnitMapping.facilityCodeField || 'organisation_unit'];
                        const orgUnitMap = configuration.orgUnitMapping.mappings.find(
                            m => this.normalizeString(m.odkValue) === this.normalizeString(facilityCode)
                        );

                        if (orgUnitMap) {
                            dhis2Id = await dhis2Service.findEventByOdkId(
                                configuration.dataSetForm.selectedProgram.id,
                                orgUnitMap.dhis2OrgUnit,
                                idMapping.dhis2Element,
                                odkIdVal
                            );
                            if (dhis2Id) console.log(`[Sync] Discovered existing DHIS2 record via lookup: ${dhis2Id} for ODK ID ${odkIdVal}`);
                        }
                    }
                }

                try {
                    if (isProgram) {
                        const event = this.transformToEvent(
                            submission,
                            configuration.deMapping.mappings,
                            configuration.orgUnitMapping,
                            configuration.orgUnitMapping.facilityCodeField || 'organisation_unit',
                            configuration.dataSetForm.selectedProgram,
                            dhis2Id
                        );
                        toPost.push(event);
                    } else {
                        const dataValues = this.transformSubmission(
                            submission,
                            configuration.deMapping.mappings,
                            configuration.orgUnitMapping,
                            configuration.orgUnitMapping.facilityCodeField || 'organisation_unit'
                        );
                        toPost.push(...dataValues);
                    }

                    submissionsInBatch.push({
                        odkId: submissionId,
                        hash: currentHash,
                        existingDhis2Id: dhis2Id
                    });
                } catch (error) {
                    syncLog.submissionsFailed++;
                    syncLog.errors.push({ submissionId, error: error.message });
                }
            }

            if (toPost.length > 0) {
                console.log(`[Sync] Pushing ${toPost.length} records...`);
                if (isProgram) {
                    const result = await dhis2Service.postEvents(toPost);
                    const eventReports = this._extractEventUids(result);

                    submissionsInBatch.forEach((sub, index) => {
                        const report = eventReports.find(r => r.index === index);
                        newSyncState[sub.odkId] = {
                            hash: sub.hash,
                            dhis2Id: report?.uid || sub.existingDhis2Id
                        };
                    });
                } else {
                    await dhis2Service.postDataValues(toPost);
                    submissionsInBatch.forEach(sub => {
                        newSyncState[sub.odkId] = { hash: sub.hash };
                    });
                }

                await dhis2Service.saveSyncState(configuration.id, newSyncState);
                syncLog.submissionsSucceeded = submissionsInBatch.length;
            } else {
                syncLog.submissionsSucceeded = 0;
            }

            syncLog.status = 'completed';
            syncLog.submissionsSkipped = skippedCount;
        } catch (error) {
            console.error('[Sync] Error:', error);
            syncLog.status = 'failed';
            syncLog.errors.push({ error: error.message });
        }

        try {
            await dhis2Service.saveSyncLog(syncLog, configuration.id);
        } catch (e) { console.error('[Sync] Log save failed:', e); }

        return syncLog;
    }

    startAutoSync(configuration) {
        const ms = (configuration.syncMode.autoSyncInterval || 60) * 60 * 1000;
        return setInterval(() => this.syncData(configuration), ms);
    }

    stopAutoSync(id) { if (id) clearInterval(id); }
}

export default new SyncService();
