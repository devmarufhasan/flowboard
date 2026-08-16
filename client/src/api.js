import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
})

export const getApiError = (error) =>
  error.response?.data?.message || (error.code === 'ECONNABORTED'
    ? 'The request timed out. Please try again.'
    : 'Unable to reach the server. Please try again.')
