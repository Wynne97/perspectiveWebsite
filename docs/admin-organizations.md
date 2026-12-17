# Operating the Organizations tab

The website admin page uses the existing Plans sign-in. The admin_organizations function also checks the Firebase token and admins/{uid} on each request. The owner dashboard and Flutter sign-in are separate.

1. Choose Organizations, then New location. Search for an existing location first.
2. Select the template before customizing subjects. Changing template restores its suggested subjects. Check the community IDs against the actual taxonomy. The city and gym shortcuts suggest paths without checking catalog existence.
3. Review the member preview. The street address stays in the private admin record. Save draft to stage edits. The current listing remains unchanged.
4. Publish the saved version to the directory. Unlist removes the directory entry. It preserves the organization, its existing signed-in record visibility and its community. Unlisting does not revoke membership.
5. Refresh to resolve an edit conflict. Copy unsaved work before discarding it.

## Release order

- Compare checked-in Firebase rules with the deployed version. Confirm no existing organization or community uses the reserved ipm_ prefix. Confirm admins/{uid} existence is the intended access policy. Rules must protect private adminOrganizations and adminLocationKeys and limit writes to server-managed records before enabling publication.
- In staging, apply reviewed rules, deploy only the Python admin_organizations function, check the endpoint in admin/config.js, then release the static admin files together. Verify the existing admin_plans and admin_stats endpoints are configured.
- Test one administrator and one ordinary user. Verify the first publication creates linked organizations, communities and organizationDirectory documents with the same ID. Test a second editor saving a stale version. Verify drafts cannot be read by a direct client. Check unrelated room and owner queries still work.
- The current list reads all operator records. Review pagination before bulk imports. Reservations match normalized name, city and address. The additional owner-registration check queries exact organization names. Check spelling and alternate names manually.
- The editor assigns subject identifiers. Operators can update a published cover and review photos or claims. Use the Flutter repository’s docs/ORGANIZATION_RELEASE.md for the additional services and billing checks.
