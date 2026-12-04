export const MANUSCRIPTS_PUBLISHED_SINCE_DATE = {
  query: `query {
	manuscriptsPublishedSinceDate (allVersions: true) {
		id
		shortId
		parentId
		created
		totalCount
		reviews {
			id
			created
			jsonData
			users {
				id
				username
				defaultIdentity {
					id
					identifier
				}
			}
		}
		decisions {
			id
			created
			jsonData
			users {
				id
				username
				defaultIdentity {
					id
					identifier
				}
			}
		}
		editors {
			id
			name
			role
		}
		status
		files {
			id
			created
			name
			tags
			storedObjects {
				type
				url
			}
		}
		meta {
			source 
		}
		submission
		supplementaryFiles
		submissionWithFields
		publishedDate
		css
	}
}
`,
}
