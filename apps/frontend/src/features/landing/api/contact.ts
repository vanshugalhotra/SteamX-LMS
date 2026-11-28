export interface ContactSubmission {
  name: string;
  email: string;
  phone: string;
  associatedWithInstitution?: 'yes' | 'no' | '';
  organisation?: string;
  role?: string;
  region: 'india' | 'north-america' | 'world';
  interests: string[];
  message?: string;
}

export class ContactSubmissionError extends Error {
  readonly code: 'ENDPOINT_NOT_CONFIGURED' | 'REQUEST_FAILED';

  constructor(
    message: string,
    code: 'ENDPOINT_NOT_CONFIGURED' | 'REQUEST_FAILED',
  ) {
    super(message);
    this.name = 'ContactSubmissionError';
    this.code = code;
  }
}

export async function submitContact(values: ContactSubmission): Promise<void> {
  // TODO(HEL-175): Configure this once the backend contact endpoint is available.
  const endpoint = import.meta.env.VITE_CONTACT_ENDPOINT as string | undefined;
  if (!endpoint) {
    throw new ContactSubmissionError(
      'Enquiry submission is not configured yet. No message was sent.',
      'ENDPOINT_NOT_CONFIGURED',
    );
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  });

  if (!response.ok) {
    throw new ContactSubmissionError(
      'The enquiry could not be sent. Please try again.',
      'REQUEST_FAILED',
    );
  }
}
