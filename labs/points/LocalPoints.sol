// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

/// In-memory experiment. No asset transfers, redemption, deposits or customer data.
contract LocalPoints {
    address public immutable proposer;
    address public immutable reviewer;
    uint256 public constant SIMULATION_CAP = 10000;
    uint256 public gross;
    uint256 public total;
    enum Stage { Unseen, Proposed, Rejected, Approved, Disputed, Reversed }
    struct Award {
        address author;
        address member;
        uint256 score;
        Stage stage;
        bytes32 reason;
    }
    mapping(bytes32 => Award) public awards;
    mapping(address => uint256) public points;
    event Proposed(bytes32 indexed eventId, address indexed author, address indexed member, uint256 score);
    event Reviewed(bytes32 indexed eventId, Stage outcome);
    event Disputed(bytes32 indexed eventId, bytes32 reason);
    event Reversed(bytes32 indexed eventId, bytes32 reason);

    constructor(address independentReviewer) {
        require(block.chainid == 31337 && independentReviewer != address(0) && independentReviewer != msg.sender);
        proposer = msg.sender;
        reviewer = independentReviewer;
    }

    function propose(bytes32 eventId, address author, address member, uint256 score) external {
        require(msg.sender == proposer);
        require(member != reviewer && member != proposer && author != reviewer && author != proposer);
        require(author != address(0) && member != address(0) && author != member);
        require(eventId != bytes32(0) && awards[eventId].stage == Stage.Unseen);
        require(score > 0 && score <= 100 && gross + score <= SIMULATION_CAP);
        awards[eventId] = Award(author, member, score, Stage.Proposed, bytes32(0));
        emit Proposed(eventId, author, member, score);
    }

    function review(bytes32 eventId, bool approve) external {
        Award storage a = awards[eventId];
        require(msg.sender == reviewer && a.stage == Stage.Proposed);
        if (approve) {
            require(gross + a.score <= SIMULATION_CAP);
            gross += a.score;
            total += a.score;
            points[a.member] += a.score;
        }
        a.stage = approve ? Stage.Approved : Stage.Rejected;
        emit Reviewed(eventId, a.stage);
    }

    function dispute(bytes32 eventId, bytes32 reason) external {
        Award storage a = awards[eventId];
        require(msg.sender == proposer && a.stage == Stage.Approved && reason != bytes32(0));
        a.reason = reason;
        a.stage = Stage.Disputed;
        emit Disputed(eventId, reason);
    }

    function resolve(bytes32 eventId, bytes32 expectedReason, bool reverse) external {
        Award storage a = awards[eventId];
        require(msg.sender == reviewer && a.stage == Stage.Disputed && a.reason == expectedReason);
        if (reverse) {
            points[a.member] -= a.score;
            total -= a.score;
            emit Reversed(eventId, a.reason);
        }
        a.stage = reverse ? Stage.Reversed : Stage.Approved;
        emit Reviewed(eventId, a.stage);
    }
}
