import axios from "axios";

const NAMESPACE = "iconnet";

export const saveSettings = async (data) => {
  return axios.post(`/api/dataStore/${NAMESPACE}/settings`, data);
};

export const loadSettings = async () => {
  return axios.get(`/api/dataStore/${NAMESPACE}/settings`);
};
