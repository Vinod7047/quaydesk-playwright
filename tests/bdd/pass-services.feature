Feature: Pass services
  People who work at the port need a valid pass.
  Employers, agents and individuals ask for changes, and a port officer decides.

  Scenario Outline: The renewal fee depends on when the pass expires
    Given I am signed in as a company with a pass that expires in <days> days
    When I ask to renew the pass for 12 months
    Then the total fee is <fee> credits

    Examples:
      | days | fee |
      | 30   | 120 |
      | 0    | 120 |
      | -4   | 160 |
      | -45  | 320 |

  Scenario: An agent renews a pass for an employer
    Given I am signed in as an agent with a pass that expires in 15 days
    When I ask to renew the pass for 12 months
    Then the total fee is 145 credits

  Scenario: An officer approves a cancellation
    Given I am signed in as a company with a pass that expires in 90 days
    When I ask to cancel the pass because "Pass lost or stolen"
    And an officer approves the application
    Then the pass status is "Cancelled"

  Scenario: An individual renews their own pass
    Given I am signed in as an individual with a pass that expires in 10 days
    When I ask to renew the pass for 24 months
    And I submit and pay for the renewal
    And an officer approves the application
    Then the pass status is "Active"
