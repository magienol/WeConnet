import React, { useState, useEffect } from 'react';
import './ConfigurationWizard.css';
import CredentialsTab from './tabs/CredentialsTab.jsx';
import DataSetFormTab from './tabs/DataSetFormTab.jsx';
import DEMappingTab from './tabs/DEMappingTab.jsx';
import OrgUnitMappingTab from './tabs/OrgUnitMappingTab.jsx';
import SyncModeTab from './tabs/SyncModeTab.jsx';
import { Settings, Database, GitBranch, MapPin, RefreshCw, Loader, Save, CheckCircle, Clock, Zap, AlertCircle } from 'lucide-react';
import { useDataQuery, useDataMutation, useDataEngine } from '@dhis2/app-runtime';
import syncService from '../services/syncService.js';
import dhis2Service from '../services/dhis2Service.js';

const CONFIG_QUERY = {
  config: {
    resource: 'dataStore/odk-bridge/config',
  },
};

const SAVE_CONFIG_MUTATION = {
  resource: 'dataStore/odk-bridge/config',
  type: 'update',
  data: ({ config }) => config,
};

const CREATE_CONFIG_MUTATION = {
  resource: 'dataStore/odk-bridge/config',
  type: 'create',
  data: ({ config }) => config,
};

const ConfigurationWizard = () => {
  const engine = useDataEngine();

  // Set engine in dhis2Service
  useEffect(() => {
    if (engine) {
      dhis2Service.setEngine(engine);
    }
  }, [engine]);

  // Detect whether we're running inside DHIS2 (system proxy available)
  useEffect(() => {
    let mounted = true;
    const runDetect = async () => {
      if (!engine) return;
      const isDhis = await dhis2Service.detectProxy();
      if (!mounted) return;
      if (isDhis) console.log('[ConfigurationWizard] Detected DHIS2 runtime (system proxy available)');
      else console.log('[ConfigurationWizard] DHIS2 runtime not detected; using local proxy fallback');
    };
    runDetect();
    return () => { mounted = false; };
  }, [engine]);

  const [activeTab, setActiveTab] = useState(0);
  const [activeInstanceId, setActiveInstanceId] = useState('default');
  const [saveStatus, setSaveStatus] = useState({
    credentials: 'idle',
    dataSetForm: 'idle',
    deMapping: 'idle',
    orgUnitMapping: 'idle',
    syncMode: 'idle'
  });
  const [configuration, setConfiguration] = useState({
    activeInstanceId: 'default',
    instances: [
      {
        id: 'default',
        name: 'Initial Instance',
        credentials: {
          odkUrl: '',
          odkUsername: '',
          odkPassword: '',
          isConnected: false,
          serverType: 'kobo'
        },
        dataSetForm: {
          selectedDataSet: null,
          selectedProgram: null,
          selectedForm: null
        },
        deMapping: {
          mappings: []
        },
        orgUnitMapping: {
          facilityCodeField: '',
          mappings: []
        },
        syncMode: {
          mode: 'manual',
          autoSyncInterval: 60
        }
      }
    ]
  });

  const { loading: loadingConfig, error: loadError, data: configData } = useDataQuery(CONFIG_QUERY);

  const [saveConfig] = useDataMutation(SAVE_CONFIG_MUTATION, {
    onComplete: () => alert('Configuration successfully updated in DHIS2 DataStore.'),
    onError: (err) => {
      if (err.details?.httpStatusCode === 404) {
        createConfig({ config: configuration });
      } else {
        alert('Save Error: ' + err.message);
      }
    },
  });

  const [createConfig] = useDataMutation(CREATE_CONFIG_MUTATION, {
    onComplete: () => alert('New configuration created in DHIS2 DataStore.'),
    onError: (err) => alert('Creation Error: ' + err.message),
  });

  useEffect(() => {
    if (configData?.config) {
      const saved = configData.config;

      // Migration Logic: Check if it's the old single-instance format
      if (saved.credentials && !saved.instances) {
        console.log('Migrating legacy single-instance configuration...');
        const migrated = {
          activeInstanceId: 'default',
          instances: [
            {
              id: 'default',
              name: 'Initial Instance',
              ...saved
            }
          ]
        };
        setConfiguration(migrated);
        return;
      }

      setConfiguration(saved);
      if (saved.activeInstanceId) {
        setActiveInstanceId(saved.activeInstanceId);
      }
    }
  }, [configData]);

  // Auto-save configuration with debounce to persist per-tab changes
  useEffect(() => {
    // don't auto-save while initial config is loading
    if (loadingConfig) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      performSave();
    }, 1000);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [configuration, loadingConfig, saveConfig]);

  // Handle Auto-Sync Lifecycle (Multi-instance aware)
  useEffect(() => {
    let syncIntervals = [];

    configuration.instances?.forEach(instance => {
      if (instance.syncMode?.mode === 'auto' && instance.syncMode?.autoSyncInterval) {
        console.log(`Starting Auto-Sync Engine for instance: ${instance.name}`);
        const interval = syncService.startAutoSync(instance);
        syncIntervals.push(interval);
      }
    });

    return () => {
      syncIntervals.forEach(interval => syncService.stopAutoSync(interval));
    };
  }, [configuration]);

  const handleManualSync = async () => {
    const activeInstance = configuration.instances.find(i => i.id === activeInstanceId);
    console.log(`Triggering Manual Sync for ${activeInstance?.name}...`);
    return await syncService.syncData(activeInstance);
  };

  const performSave = async () => {
    const dirtySections = Object.keys(saveStatus).filter(k => saveStatus[k] === 'dirty');
    if (dirtySections.length === 0) return;

    // set saving state for dirty sections
    setSaveStatus(prev => {
      const next = { ...prev };
      dirtySections.forEach(s => (next[s] = 'saving'));
      return next;
    });

    try {
      await dhis2Service.saveConfiguration(configuration);
      setSaveStatus(prev => {
        const next = { ...prev };
        dirtySections.forEach(s => (next[s] = 'saved'));
        return next;
      });
    } catch (e) {
      console.error('Auto-save failed:', e);
      setSaveStatus(prev => {
        const next = { ...prev };
        dirtySections.forEach(s => (next[s] = 'error'));
        return next;
      });
    }
  };

  const tabs = [
    { id: 0, name: '1. Credentials', icon: Settings },
    { id: 1, name: '2. Data Set & Form', icon: Database },
    { id: 2, name: '3. DE Mapping', icon: GitBranch },
    { id: 3, name: '4. Org Unit Mapping', icon: MapPin },
    { id: 4, name: '5. Sync Mode', icon: RefreshCw }
  ];

  const updateConfiguration = (section, data) => {
    // mark this section as dirty
    setSaveStatus(prev => ({ ...prev, [section]: 'dirty' }));

    setConfiguration(prev => {
      const updatedInstances = prev.instances.map(instance => {
        if (instance.id === activeInstanceId) {
          return {
            ...instance,
            [section]: { ...(instance[section] || {}), ...data }
          };
        }
        return instance;
      });

      return {
        ...prev,
        instances: updatedInstances
      };
    });
  };

  const addInstance = () => {
    const newId = `instance-${Date.now()}`;
    const newInstance = {
      id: newId,
      name: `Instance ${configuration.instances.length + 1}`,
      credentials: { odkUrl: '', odkUsername: '', odkPassword: '', isConnected: false, serverType: 'kobo' },
      dataSetForm: { selectedDataSet: null, selectedProgram: null, selectedForm: null },
      deMapping: { mappings: [] },
      orgUnitMapping: { facilityCodeField: '', mappings: [] },
      syncMode: { mode: 'manual', autoSyncInterval: 60 }
    };

    setConfiguration(prev => ({
      ...prev,
      instances: [...prev.instances, newInstance],
      activeInstanceId: newId
    }));
    setActiveInstanceId(newId);
    setActiveTab(0);
  };

  const removeInstance = (id) => {
    if (configuration.instances.length <= 1) {
      alert('You must have at least one instance.');
      return;
    }

    setConfiguration(prev => {
      const updatedInstances = prev.instances.filter(i => i.id !== id);
      const nextActiveId = id === activeInstanceId ? updatedInstances[0].id : activeInstanceId;

      setActiveInstanceId(nextActiveId);
      return {
        ...prev,
        instances: updatedInstances,
        activeInstanceId: nextActiveId
      };
    });
  };

  const switchInstance = (id) => {
    setActiveInstanceId(id);
    setConfiguration(prev => ({ ...prev, activeInstanceId: id }));
  };

  const renameInstance = (id, newName) => {
    setConfiguration(prev => ({
      ...prev,
      instances: prev.instances.map(i => i.id === id ? { ...i, name: newName } : i)
    }));
  };

  const handleSave = () => {
    saveConfig({ config: configuration });
  };

  const renderTabContent = () => {
    if (loadingConfig) {
      return (
        <div className="loading">
          <Loader size={32} className="spinner" />
          <span style={{ marginLeft: '15px' }}>Retrieving application settings...</span>
        </div>
      );
    }

    if (loadError && loadError.details?.httpStatusCode !== 404) {
      return (
        <div className="alert alert-error">
          <AlertCircle size={24} />
          <div style={{ marginLeft: '10px' }}>
            <strong>Critical Error:</strong> Failed to load application settings from DHIS2 DataStore.
            <p>{loadError.message}</p>
          </div>
        </div>
      );
    }

    const activeInstance = configuration.instances.find(i => i.id === activeInstanceId) || configuration.instances[0];

    switch (activeTab) {
      case 0:
        return (
          <CredentialsTab
            credentials={activeInstance.credentials}
            updateConfiguration={(data) => updateConfiguration('credentials', data)}
            saveStatus={saveStatus.credentials}
            instances={configuration.instances}
            activeInstanceId={activeInstanceId}
            onAddInstance={addInstance}
            onRemoveInstance={removeInstance}
            onSwitchInstance={switchInstance}
            onRenameInstance={renameInstance}
          />
        );
      case 1:
        return (
          <DataSetFormTab
            dataSetForm={activeInstance.dataSetForm}
            updateConfiguration={updateConfiguration}
            saveStatus={saveStatus.dataSetForm}
            isODKConnected={activeInstance.credentials.isConnected}
            credentials={activeInstance.credentials}
          />
        );
      case 2:
        return (
          <DEMappingTab
            deMapping={activeInstance.deMapping}
            selectedDataSet={activeInstance.dataSetForm.selectedDataSet}
            selectedProgram={activeInstance.dataSetForm.selectedProgram}
            selectedForm={activeInstance.dataSetForm.selectedForm}
            updateConfiguration={(data) => updateConfiguration('deMapping', data)}
            saveStatus={saveStatus.deMapping}
          />
        );
      case 3:
        return (
          <OrgUnitMappingTab
            orgUnitMapping={activeInstance.orgUnitMapping}
            selectedForm={activeInstance.dataSetForm.selectedForm}
            updateConfiguration={(data) => updateConfiguration('orgUnitMapping', data)}
            saveStatus={saveStatus.orgUnitMapping}
          />
        );
      case 4:
        return (
          <SyncModeTab
            syncMode={activeInstance.syncMode}
            configuration={activeInstance}
            updateConfiguration={(data) => updateConfiguration('syncMode', data)}
            saveStatus={saveStatus.syncMode}
            onSave={async () => { await performSave(); }}
            onManualSync={handleManualSync}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="configuration-wizard">
      <div className="wizard-header">
        <div className="header-icon">
          <RefreshCw size={32} />
        </div>
        <div className="header-content">
          <h1>iConnect</h1>
          <p>Integrated Data Bridge for ODK /KoboToolBox and DHIS2</p>
        </div>
      </div>

      <div className="wizard-tabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              id={`tab-btn-${tab.id}`}
            >
              <Icon size={18} />
              <span>{tab.name}</span>
            </button>
          );
        })}
      </div>

      <div className="wizard-content">
        {renderTabContent()}
      </div>

      <footer className="wizard-footer" style={{
        marginTop: '3rem',
        padding: '2rem',
        borderTop: '1px solid #e5e7eb',
        textAlign: 'center',
        color: '#6b7280',
        fontSize: '0.85rem'
      }}>
        <div style={{ marginBottom: '0.5rem', fontWeight: 'bold', color: '#374151' }}>
          iConnect — Data Synchronization Platform
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', flexWrap: 'wrap' }}>
          <div>
            <span style={{ textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>Developed By</span>
            <strong>James Poijo & Koses Bilali</strong>
          </div>
          <div>
            <span style={{ textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.05em', display: 'block', marginBottom: '4px' }}>Institutions</span>
            <strong>MOH South Sudan & HISP South Sudan</strong>
          </div>
        </div>
        <div style={{ marginTop: '1.5rem', fontSize: '0.75rem', opacity: 0.8 }}>
          &copy; {new Date().getFullYear()} MOH South Sudan. All rights reserved.
        </div>
      </footer>
    </div>
  );
};

export default ConfigurationWizard;
