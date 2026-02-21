import axios from "axios";

const dhis2 = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" }
});

export const getDHIS2DataElements = async () => {
  const res = await dhis2.get("/dataElements.json?paging=false");
  return res.data.dataElements;
};

export const getOrgUnits = async () => {
  const res = await dhis2.get("/organisationUnits.json?paging=false");
  return res.data.organisationUnits;
};
