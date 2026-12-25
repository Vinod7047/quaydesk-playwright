pipeline {
  // Playwright's own image has Node.js and all the browsers installed.
  // Keep its version the same as @playwright/test in package.json.
  agent {
    docker {
      image 'mcr.microsoft.com/playwright:v1.66.1-noble'
      args '--ipc=host'
    }
  }

  parameters {
    choice(name: 'SUITE', choices: ['regression', 'smoke'], description: 'Which tests to run')
  }

  triggers {
    cron('H 1 * * 1-5') // Each weekday night.
  }

  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
  }

  environment {
    HOME = "${WORKSPACE}" // npm needs a home folder it can write to.
    PLAYWRIGHT_JUNIT_OUTPUT_FILE = 'test-results/junit.xml'
    PLAYWRIGHT_HTML_OPEN = 'never'
  }

  stages {
    stage('Install') {
      steps { sh 'npm ci' }
    }
    stage('Lint and type check') {
      steps {
        sh 'npm run lint'
        sh 'npm run typecheck'
      }
    }
    stage('Smoke tests') {
      when { expression { params.SUITE == 'smoke' } }
      steps { sh 'npm run test:smoke -- --reporter=list,junit,html' }
    }
    stage('Regression tests') {
      when { expression { params.SUITE != 'smoke' } }
      steps { sh 'npm run test:all-browsers -- --reporter=list,junit,html' }
    }
  }

  post {
    always {
      junit 'test-results/junit.xml'
      archiveArtifacts artifacts: 'playwright-report/**', allowEmptyArchive: true
    }
  }
}
