import React, { useState, useEffect } from 'react';
import { RefreshCw, Save, CheckCircle, Clock, Zap, AlertCircle, BarChart2 } from 'lucide-react';
import odkService from '../../services/odkService.js';
import dhis2Service from '../../services/dhis2Service.js';

const SyncModeTab = ({ syncMode, configuration, updateConfiguration, onSave, onManualSync, saveStatus }) => {
    const [mode, setMode] = useState(syncMode.mode || 'manual');
    const [autoSyncInterval, setAutoSyncInterval] = useState(syncMode.autoSyncInterval || 60);
    const [isSaving, setIsSaving] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [stats, setStats] = useState({
        odkTotal: 0,
        dhis2Synced: 0,
        loading: false
    });

    useEffect(() => {
        if (configuration?.dataSetForm?.selectedForm?.id) {
            loadStats();
        }
    }, [configuration?.dataSetForm?.selectedForm, configuration?.credentials]);

    const loadStats = async () => {
        setStats(prev => ({ ...prev, loading: true }));
        try {
            // Get ODK Count
            odkService.setCredentials(
                configuration.credentials.odkUrl,
                configuration.credentials.odkUsername,
                configuration.credentials.odkPassword,
                configuration.credentials.serverType || 'odk'
            );
            const submissions = await odkService.getSubmissions(1, configuration.dataSetForm.selectedForm.id);
            const odkTotal = submissions.length;

            // Get DHIS2 Synced Count (from logs specific to this instance)
            const logs = await dhis2Service.getSyncLogs(configuration.id);
            const dhis2Synced = logs.reduce((sum, log) => sum + (log.submissionsSucceeded || 0), 0);

            setStats({
                odkTotal,
                dhis2Synced,
                loading: false
            });
        } catch (error) {
            console.error('Error loading stats:', error);
            setStats(prev => ({ ...prev, loading: false }));
        }
    };

    const handleManualSync = async () => {
        setIsSyncing(true);
        try {
            await onManualSync();
            alert('Manual sync completed successfully!');
        } catch (error) {
            console.error('Manual sync failed:', error);
            alert('Manual sync failed: ' + error.message);
        } finally {
            setIsSyncing(false);
        }
    };

    const handleModeChange = (newMode) => {
        setMode(newMode);
        updateConfiguration({
            mode: newMode,
            autoSyncInterval: autoSyncInterval
        });
    };

    const handleIntervalChange = (e) => {
        const value = parseInt(e.target.value) || 60;
        setAutoSyncInterval(value);
        updateConfiguration({
            mode: mode,
            autoSyncInterval: value
        });
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await onSave();
            alert('Configuration saved successfully!');
        } catch (error) {
            console.error('Error saving configuration:', error);
            alert('Error saving configuration. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="tab-content">
            <div className="tab-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <RefreshCw size={28} />
                            <span>5. Sync Mode</span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                            {saveStatus === 'saving' && 'Saving...'}
                            {saveStatus === 'dirty' && 'Unsaved changes'}
                            {saveStatus === 'saved' && 'Saved'}
                            {saveStatus === 'error' && 'Save error'}
                        </div>
                    </div>
            <p className="tab-description">
                Configure how data should be synchronized from ODK to DHIS2. Choose between automatic
                synchronization or manual sync on demand.
            </p>

            <div className="form-section">
                <div className="section-title">Synchronization Mode</div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                    {/* Manual Sync Option */}
                    <div
                        onClick={() => handleModeChange('manual')}
                        style={{
                            border: `2px solid ${mode === 'manual' ? '#5b4fc4' : '#e5e7eb'}`,
                            borderRadius: '0.5rem',
                            padding: '1.25rem',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            backgroundColor: mode === 'manual' ? '#f5f3ff' : 'white'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'start', gap: '1rem' }}>
                            <input
                                type="radio"
                                name="syncMode"
                                checked={mode === 'manual'}
                                onChange={() => handleModeChange('manual')}
                                style={{ marginTop: '0.25rem', cursor: 'pointer' }}
                            />
                            <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    <Clock size={20} color={mode === 'manual' ? '#5b4fc4' : '#6b7280'} />
                                    <strong style={{ fontSize: '1rem', color: mode === 'manual' ? '#5b4fc4' : '#1f2937' }}>
                                        Manual Sync
                                    </strong>
                                </div>
                                <p style={{ margin: 0, fontSize: '0.875rem', color: '#6b7280', lineHeight: '1.5' }}>
                                    Data will only be synchronized when you manually trigger the sync process.
                                    This gives you full control over when data is pushed to DHIS2.
                                </p>

                                <div style={{
                                    marginTop: '1rem',
                                    padding: '1rem',
                                    backgroundColor: 'white',
                                    borderRadius: '0.375rem',
                                    border: '1px solid #e5e7eb',
                                    fontSize: '0.875rem'
                                }}>
                                    <div style={{ fontWeight: 'bold', marginBottom: '0.5rem', color: '#374151' }}>Configuration Summary:</div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '0.5rem' }}>
                                        <span style={{ color: '#6b7280' }}>Destination:</span>
                                        <span style={{ color: (configuration?.dataSetForm?.selectedDataSet || configuration?.dataSetForm?.selectedProgram) ? '#059669' : '#dc2626' }}>
                                            {(configuration?.dataSetForm?.selectedDataSet?.displayName || configuration?.dataSetForm?.selectedProgram?.displayName) || '❌ Not Selected'}
                                        </span>
                                        <span style={{ color: '#6b7280' }}>Source Form:</span>
                                        <span style={{ color: configuration?.dataSetForm?.selectedForm ? '#059669' : '#dc2626' }}>
                                            {configuration?.dataSetForm?.selectedForm?.name || '❌ Not Selected'}
                                        </span>
                                        <span style={{ color: '#6b7280' }}>Mappings:</span>
                                        <span style={{ color: configuration?.deMapping?.mappings?.length > 0 ? '#059669' : '#dc2626' }}>
                                            {configuration?.deMapping?.mappings?.length || 0} elements mapped
                                        </span>
                                        <span style={{ color: '#6b7280' }}>Source Records:</span>
                                        <span style={{ fontWeight: 'bold' }}>
                                            {stats.loading ? '...' : stats.odkTotal} available in ODK
                                        </span>
                                        <span style={{ color: '#6b7280' }}>Sync Progress:</span>
                                        <span style={{ color: stats.dhis2Synced >= stats.odkTotal && stats.odkTotal > 0 ? '#059669' : '#b45309', fontWeight: 'bold' }}>
                                            {stats.loading ? '...' : stats.dhis2Synced} successfully pushed
                                        </span>
                                    </div>
                                </div>

                                {mode === 'manual' && (
                                    <div className="alert alert-info" style={{ marginTop: '1rem', padding: '0.75rem', fontSize: '0.8125rem' }}>
                                        <AlertCircle size={16} />
                                        <span>
                                            <strong>Cache Hint:</strong> If you see 404 errors, please
                                            <strong> press Ctrl + Shift + R</strong> (Hard Refresh) to load the new Sync Logic.
                                        </span>
                                    </div>
                                )}

                                {mode === 'manual' && (
                                    <div style={{ marginTop: '1rem' }}>
                                        {(!(configuration?.dataSetForm?.selectedDataSet || configuration?.dataSetForm?.selectedProgram) || !configuration?.dataSetForm?.selectedForm) ? (
                                            <div className="alert alert-warning" style={{ margin: 0, padding: '0.75rem' }}>
                                                <AlertCircle size={16} />
                                                <span style={{ fontSize: '0.8125rem' }}>Please select a Data Set or Program, and Source Form in Tab 2.</span>
                                            </div>
                                        ) : (
                                            <button
                                                className="btn btn-primary"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleManualSync();
                                                }}
                                                disabled={isSyncing}
                                                style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
                                            >
                                                {isSyncing ? (
                                                    <>
                                                        <RefreshCw size={16} className="spinner" style={{ marginRight: '0.5rem' }} />
                                                        Syncing...
                                                    </>
                                                ) : (
                                                    <>
                                                        <RefreshCw size={16} style={{ marginRight: '0.5rem' }} />
                                                        Run Manual Sync Now
                                                    </>
                                                )}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Auto Sync Option */}
                    <div
                        onClick={() => handleModeChange('auto')}
                        style={{
                            border: `2px solid ${mode === 'auto' ? '#5b4fc4' : '#e5e7eb'}`,
                            borderRadius: '0.5rem',
                            padding: '1.25rem',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            backgroundColor: mode === 'auto' ? '#f5f3ff' : 'white'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'start', gap: '1rem' }}>
                            <input
                                type="radio"
                                name="syncMode"
                                checked={mode === 'auto'}
                                onChange={() => handleModeChange('auto')}
                                style={{ marginTop: '0.25rem', cursor: 'pointer' }}
                            />
                            <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    <Zap size={20} color={mode === 'auto' ? '#5b4fc4' : '#6b7280'} />
                                    <strong style={{ fontSize: '1rem', color: mode === 'auto' ? '#5b4fc4' : '#1f2937' }}>
                                        Automatic Sync
                                    </strong>
                                </div>
                                <p style={{ margin: 0, fontSize: '0.875rem', color: '#6b7280', lineHeight: '1.5', marginBottom: '1rem' }}>
                                    Data will be automatically synchronized at regular intervals. The system will
                                    check for new ODK submissions and push them to DHIS2 automatically.
                                </p>

                                {mode === 'auto' && (
                                    <div className="input-group" style={{ marginTop: '1rem' }}>
                                        <label className="input-label">Sync Interval (minutes)</label>
                                        <input
                                            type="number"
                                            className="input-field"
                                            min="5"
                                            max="1440"
                                            value={autoSyncInterval}
                                            onChange={handleIntervalChange}
                                            onClick={(e) => e.stopPropagation()}
                                            style={{ maxWidth: '200px' }}
                                        />
                                        <small style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '0.25rem', display: 'block' }}>
                                            How often to check for new data (minimum 5 minutes)
                                        </small>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="info-box" style={{ marginTop: '2rem' }}>
                <div className="info-box-icon">
                    <RefreshCw size={20} />
                </div>
                <div className="info-box-content">
                    <strong>Recommendation:</strong> For production environments with frequent data collection,
                    automatic sync is recommended. For testing or low-volume scenarios, manual sync provides
                    better control and allows you to review data before synchronization.
                </div>
            </div>

            <div className="action-buttons" style={{ marginTop: '2rem', paddingTop: '2rem', borderTop: '2px solid #e5e7eb' }}>
                <button
                    className="btn btn-success"
                    onClick={handleSave}
                    disabled={isSaving}
                    style={{ fontSize: '1rem', padding: '0.75rem 2rem' }}
                >
                    {isSaving ? (
                        <>
                            <RefreshCw size={20} className="spinner" />
                            <span>Saving Configuration...</span>
                        </>
                    ) : (
                        <>
                            <Save size={20} />
                            <span>Save Configuration</span>
                        </>
                    )}
                </button>
            </div>

            {
                mode === 'auto' && (
                    <div className="alert alert-info" style={{ marginTop: '1rem' }}>
                        <CheckCircle size={18} />
                        <span>
                            Automatic sync will start immediately after saving. You can monitor sync status
                            from the dashboard.
                        </span>
                    </div>
                )
            }
        </div >
    );
};

export default SyncModeTab;
