import axios from 'axios';

/**
 * ODK/Kobo Service - Version 3.0 (Backend Proxy Enabled)
 * This service now communicates with our local Node.js proxy to avoid CORS.
 */
class ODKService {
    constructor() {
        this.backendUrl = 'http://localhost:5000/api';
        this.creds = null;
    }

    setCredentials(url, username, password, serverType = 'kobo') {
        this.creds = { url, username, password, serverType };
    }

    async getForms() {
        try {
            const response = await axios.post(`${this.backendUrl}/fetch-forms`, this.creds);
            return response.data;
        } catch (error) {
            console.error('Frontend Service Error:', error.message);
            throw new Error(error.response?.data?.error || 'Failed to connect to backend proxy.');
        }
    }

    async getFormSchema(formId) {
        try {
            const response = await axios.post(`${this.backendUrl}/fetch-schema`, {
                ...this.creds,
                formId
            });
            return response.data;
        } catch (error) {
            throw new Error('Could not fetch form schema via backend.');
        }
    }

    async getSubmissions(projectId, formId) {
        try {
            const response = await axios.post(`${this.backendUrl}/fetch-submissions`, {
                ...this.creds,
                projectId,
                formId
            });
            return response.data;
        } catch (error) {
            console.error('Frontend Service Error:', error.message);
            throw new Error('Failed to fetch submissions via backend.');
        }
    }
}

export default new ODKService();
