export function githubEnvironmentSubject(
  githubRepo: string,
  githubOwnerId: string,
  githubRepositoryId: string,
  envName: string,
): string {
  const [githubOwner, githubRepository] = githubRepo.split('/');
  if (!githubOwner || !githubRepository) {
    throw new Error('githubRepo must be in owner/repo format.');
  }

  return `repo:${githubOwner}@${githubOwnerId}/${githubRepository}@${githubRepositoryId}:environment:${envName}`;
}
